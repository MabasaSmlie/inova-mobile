begin;
create table categories(
 category_id uuid primary key default gen_random_uuid(),parent_category_id uuid references categories,
 category_name text not null,slug text not null unique check(slug~'^[a-z0-9-]+$'),description text,image_url text,is_active boolean not null default true
);
insert into categories(category_name,slug) values
 ('iPhones','iphones'),('Apple Watches','apple-watches'),('Accessories','accessories'),('Combo Deals','combo-deals');
insert into categories(category_name,slug,parent_category_id)
select entry.name,entry.slug,c.category_id from (values
 ('Screen Protectors','screen-protectors'),('Pouches and Covers','pouches-covers'),('Camera Protectors','camera-protectors'),
 ('Watch Straps','watch-straps'),('Watch Protectors','watch-protectors'),('Watch Chargers','watch-chargers')) entry(name,slug)
cross join categories c where c.slug='accessories';
alter table products add column category_id uuid references categories,
 add column product_type text not null default 'iphone' check(product_type in('iphone','watch','accessory','bundle')),
 add column specifications jsonb not null default '{}';
update products set category_id=(select category_id from categories where slug='iphones');
alter table product_variants drop constraint product_variants_storage_capacity_check;
alter table product_variants add constraint valid_storage check(storage_capacity>=0),
 add column watch_case_size text,add column connectivity text,add column material text;
create table accessory_compatibility(
 compatibility_id uuid primary key default gen_random_uuid(),accessory_variant_id uuid not null references product_variants on delete cascade,
 compatible_device_model text not null,compatible_case_size text,unique(accessory_variant_id,compatible_device_model)
);
create table restock_requests(
 user_id uuid not null references profiles on delete cascade,variant_id uuid not null references product_variants on delete cascade,
 created_at timestamptz not null default now(),primary key(user_id,variant_id)
);
create table accessory_stock_settings(
 variant_id uuid primary key references product_variants,low_stock_threshold integer not null default 5 check(low_stock_threshold>=0)
);
create table product_bundles(
 bundle_id uuid primary key default gen_random_uuid(),product_id uuid not null unique references products,
 bundle_name text not null,description text,is_active boolean not null default false
);
create table bundle_items(
 bundle_item_id uuid primary key default gen_random_uuid(),bundle_id uuid not null references product_bundles on delete cascade,
 variant_id uuid not null references product_variants,quantity integer not null check(quantity between 1 and 20),unique(bundle_id,variant_id)
);
do $$ declare table_name text; begin
 foreach table_name in array array['categories','accessory_compatibility','restock_requests','accessory_stock_settings','product_bundles','bundle_items'] loop
  execute format('alter table public.%I enable row level security',table_name);
  execute format('revoke all on public.%I from anon,authenticated',table_name);
  execute format('grant all on public.%I to service_role',table_name);
 end loop;
end $$;
alter view public_catalogue rename to catalogue_inventory;
create view public_catalogue with(security_invoker=true) as
 select d.*,p.product_type,c.slug category_slug,p.specifications,v.watch_case_size,v.connectivity,v.material,v.variant_id,
 coalesce((select jsonb_agg(a.compatible_device_model order by a.compatible_device_model) from accessory_compatibility a where a.accessory_variant_id=v.variant_id),'[]') compatibility,
 coalesce((select jsonb_agg(jsonb_build_object('name',component.model_name,'quantity',item.quantity) order by item.bundle_item_id)
 from product_bundles bundle join bundle_items item using(bundle_id) join product_variants variant using(variant_id)
 join products component on component.product_id=variant.product_id where bundle.product_id=p.product_id and bundle.is_active),'[]') bundle_contents
 from catalogue_inventory d join products p using(slug) left join categories c using(category_id)
 join product_variants v on v.variant_id=coalesce((select i.variant_id from inventory i where i.inventory_id=d.id::uuid),d.id::uuid)
 where c.category_id is null or c.is_active;
revoke all on public_catalogue from anon,authenticated;
grant select on public_catalogue to service_role;
create function notify_restock() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.stock_status='available' and (tg_op='INSERT' or old.stock_status<>'available') then
  with subscribers as (delete from restock_requests where variant_id=new.variant_id returning user_id)
  insert into notifications(user_id,title,message)
  select s.user_id,'Back in stock',p.model_name from subscribers s cross join product_variants v join products p using(product_id)
  where v.variant_id=new.variant_id;
 end if;
 return new;
end $$;
create trigger notify_catalogue_restock after insert or update of stock_status on inventory for each row execute function notify_restock();
create function set_accessory_compatibility(p_variant uuid,p_models text[]) returns void
language plpgsql set search_path=public as $$
begin
 perform v.variant_id from product_variants v join products p using(product_id)
 where v.variant_id=p_variant and p.product_type in('accessory','bundle') for update of v for share of p;
 if not found then raise exception 'Accessory variant required'; end if;
 delete from accessory_compatibility where accessory_variant_id=p_variant;
 insert into accessory_compatibility(accessory_variant_id,compatible_device_model)
 select p_variant,model from unnest(p_models) as selection(model);
end $$;
revoke execute on function set_accessory_compatibility(uuid,text[]) from public,anon,authenticated;
grant execute on function set_accessory_compatibility(uuid,text[]) to service_role;

-- Each unit uses the same row-locked reservation and sale lifecycle as a phone.
create view accessory_inventory with(security_invoker=true) as
select v.variant_id,v.sku,count(i.inventory_id) filter(where i.stock_status='available') available_quantity,
 count(i.inventory_id) filter(where i.stock_status='reserved') reserved_quantity,
 count(i.inventory_id) filter(where i.stock_status='sold') sold_quantity,
 coalesce(s.low_stock_threshold,5) low_stock_threshold
from product_variants v join products p using(product_id)
left join inventory i using(variant_id) left join accessory_stock_settings s using(variant_id)
where p.product_type in('accessory','bundle') group by v.variant_id,v.sku,s.low_stock_threshold;
revoke all on accessory_inventory from anon,authenticated;
grant select on accessory_inventory to service_role;

create function receive_accessory_stock(p_variant uuid,p_quantity integer,p_cost numeric,p_threshold integer) returns void
language plpgsql set search_path=public as $$
declare unit_prefix text; kind text; target_product uuid;
begin
 if p_quantity is null or p_quantity not between 1 and 500 or p_threshold is null or p_threshold<0 then raise exception 'Invalid quantity'; end if;
 select v.sku,p.product_type,p.product_id into unit_prefix,kind,target_product from product_variants v join products p using(product_id)
 where v.variant_id=p_variant and p.product_type in('accessory','bundle') for update of v;
 if not found then raise exception 'Accessory or combo variant required'; end if;
 if kind='bundle' and not exists(select 1 from product_bundles b join bundle_items i using(bundle_id)
  where b.product_id=target_product and b.is_active) then raise exception 'Configure the combo contents first'; end if;
 insert into inventory(variant_id,sku,purchase_cost,stock_status)
 select p_variant,unit_prefix||'-'||gen_random_uuid(),p_cost,'available' from generate_series(1,p_quantity);
 insert into accessory_stock_settings values(p_variant,p_threshold)
 on conflict(variant_id) do update set low_stock_threshold=excluded.low_stock_threshold;
end $$;
revoke execute on function receive_accessory_stock(uuid,integer,numeric,integer) from public,anon,authenticated;
grant execute on function receive_accessory_stock(uuid,integer,numeric,integer) to service_role;

create function configure_stocked_combo(p_product uuid,p_components jsonb) returns void
language plpgsql set search_path=public as $$
declare bundle uuid; model text; component record;
begin
 select model_name into model from products where product_id=p_product and product_type='bundle' for update;
 if not found then raise exception 'Combo product required'; end if;
 if exists(select 1 from inventory i join product_variants v using(variant_id)
  where v.product_id=p_product and i.stock_status in('available','reserved')) then raise exception 'Remove available combo stock before changing its contents'; end if;
 insert into product_bundles(product_id,bundle_name,is_active) values(p_product,model,true)
 on conflict(product_id) do update set bundle_name=excluded.bundle_name,is_active=true returning bundle_id into bundle;
 delete from bundle_items where bundle_id=bundle;
 for component in select * from jsonb_to_recordset(p_components) as item(variant_id uuid,quantity integer) loop
  if not exists(select 1 from product_variants v join products p using(product_id) where v.variant_id=component.variant_id and p.product_type<>'bundle')
   then raise exception 'Invalid component variant'; end if;
  insert into bundle_items(bundle_id,variant_id,quantity) values(bundle,component.variant_id,component.quantity);
 end loop;
end $$;
revoke execute on function configure_stocked_combo(uuid,jsonb) from public,anon,authenticated;
grant execute on function configure_stocked_combo(uuid,jsonb) to service_role;
commit;
