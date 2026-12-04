begin;
create table profiles(user_id uuid primary key references auth.users on delete cascade, full_name text, email text, phone_number text, role text not null default 'customer' check(role in('customer','admin')), created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(user_id,full_name,email) values(new.id,new.raw_user_meta_data->>'full_name',new.email); return new; end $$;
create trigger create_profile after insert on auth.users for each row execute function public.create_profile();
insert into profiles(user_id,full_name,email) select id,raw_user_meta_data->>'full_name',email from auth.users on conflict do nothing;

create table products(product_id uuid primary key default gen_random_uuid(), model_name text not null, slug text not null unique check(slug ~ '^[a-z0-9-]+$'), description text, screen_size text not null, processor text not null, camera text not null, release_year integer not null, is_featured boolean not null default false, is_new_arrival boolean not null default false, is_active boolean not null default false, created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table product_variants(variant_id uuid primary key default gen_random_uuid(), product_id uuid not null references products, storage_capacity integer not null check(storage_capacity>0), colour text not null, condition text not null check(condition in('Brand-new','Pre-owned')), price numeric(12,2) not null check(price>0), discount_price numeric(12,2) check(discount_price>0 and discount_price<price), warranty_months integer check(warranty_months>=0), sku text not null unique, created_at timestamptz not null default now(),unique(product_id,storage_capacity,colour,condition));
create table settings(key text primary key, value jsonb not null);
insert into settings values('store','{"business_name":"iNova Mobile","slogan":"Premium iPhones. Smart Prices.","whatsapp":"27684947164"}');
create table promotions(promotion_id uuid primary key default gen_random_uuid(), promotion_name text not null, discount_code text not null unique check(discount_code=upper(discount_code)),discount_type text not null check(discount_type in('percentage','fixed')),discount_value numeric(12,2) not null check(discount_value>0 and (discount_type='fixed' or discount_value<=100)),start_date timestamptz not null default now(),end_date timestamptz,usage_limit integer check(usage_limit>0),is_active boolean not null default false,check(end_date is null or end_date>start_date));
create table promotion_products(promotion_id uuid references promotions,product_id uuid references products,primary key(promotion_id,product_id));

create table orders(
 order_id uuid primary key default gen_random_uuid(),order_reference text unique not null,user_id uuid references auth.users on delete set null,
 customer_name text not null,customer_email text not null,customer_phone text not null,order_source text not null default 'website' check(order_source in('website','whatsapp')),
 delivery_method text not null check(delivery_method in('delivery','collection')),delivery_address jsonb,delivery_fee numeric(12,2) not null check(delivery_fee>=0),
 subtotal numeric(12,2) not null check(subtotal>0),discount_amount numeric(12,2) not null check(discount_amount between 0 and subtotal),total_amount numeric(12,2) not null check(total_amount>0 and total_amount=subtotal-discount_amount+delivery_fee),
 payment_provider text not null default 'payfast' check(payment_provider in('payfast','payfast_sandbox')),order_status text not null default 'pending_payment' check(order_status in('pending_payment','payment_confirmed','payment_failed','cancelled','refunded','payment_review')),
 fulfilment_status text not null default 'pending' check(fulfilment_status in('pending','processing','ready_for_collection','shipped','delivered','collected','cancelled')),
 tracking_number text,tracking_token_hash text unique not null,order_notes text,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index orders_owner on orders(user_id,created_at desc);
create table inventory(
 inventory_id uuid primary key default gen_random_uuid(),variant_id uuid not null references product_variants,sku text not null unique,imei_number text unique,serial_number text unique,
 battery_health int check(battery_health between 0 and 100),condition_grade text,purchase_cost numeric(12,2) check(purchase_cost>=0),selling_price_override numeric(12,2) check(selling_price_override>0),
 stock_status text not null default 'unavailable' check(stock_status in('available','reserved','sold','unavailable')),
 reserved_order_id uuid references orders,reserved_until timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check((stock_status='reserved')=(reserved_order_id is not null and reserved_until is not null)));
create index inventory_variant on inventory(variant_id,stock_status);
create index inventory_expiry on inventory(reserved_until) where stock_status='reserved';
create table product_images(image_id uuid primary key default gen_random_uuid(),product_id uuid not null references products,variant_id uuid references product_variants,inventory_id uuid references inventory,image_url text not null,alt_text text,display_order int not null default 0);
create table order_items(item_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,product_id uuid not null references products,variant_id uuid not null references product_variants,inventory_id uuid not null references inventory,product_name_snapshot text not null,product_details_snapshot jsonb not null,quantity int not null default 1 check(quantity=1),unit_price numeric(12,2) not null check(unit_price>0),subtotal numeric(12,2) generated always as (quantity*unit_price) stored,unique(order_id,inventory_id));
create table payments(payment_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,payment_method text,payment_provider text not null,transaction_reference text not null,amount numeric(12,2) not null check(amount>0),payment_status text not null check(payment_status in('confirmed','failed','cancelled','review','refunded')),paid_at timestamptz,created_at timestamptz not null default now(),unique(payment_provider,transaction_reference));
create unique index one_confirmed_payment on payments(order_id) where payment_status='confirmed';
create table payment_events(event_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,payment_provider text not null,transaction_reference text not null,event_status text not null,amount numeric(12,2) not null,created_at timestamptz not null default now(),unique(payment_provider,transaction_reference,event_status));
create table addresses(address_id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,street text not null,suburb text not null,city text not null,province text not null,postal text not null,country text not null default 'South Africa',is_default boolean not null default false);
create table cart_items(cart_item_id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,variant_id uuid not null references product_variants,inventory_id uuid references inventory,quantity int not null check(quantity>0),created_at timestamptz not null default now(),unique(user_id,inventory_id));
create table wishlist(wishlist_id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,product_id uuid not null references products,created_at timestamptz not null default now(),unique(user_id,product_id));
create table reviews(review_id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete set null,product_id uuid not null references products,order_item_id uuid not null unique references order_items,rating int not null check(rating between 1 and 5),comment text not null,moderation_status text not null default 'pending' check(moderation_status in('pending','approved','rejected')),created_at timestamptz not null default now());
create table returns(return_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,order_item_id uuid not null unique references order_items,reason text not null,return_status text not null default 'requested' check(return_status in('requested','approved','rejected','received','closed')),refund_amount numeric(12,2) check(refund_amount>=0),created_at timestamptz not null default now());
create table refunds(refund_id uuid primary key default gen_random_uuid(),payment_id uuid not null references payments,return_id uuid references returns,provider_reference text not null unique,amount numeric(12,2) not null check(amount>0),created_at timestamptz not null default now());
create table promotion_redemptions(promotion_id uuid not null references promotions,order_id uuid not null unique references orders,primary key(promotion_id,order_id));
create table newsletter_subscriptions(email text primary key,created_at timestamptz not null default now());
create table notifications(notification_id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade,title text not null,message text not null,is_read boolean not null default false,created_at timestamptz not null default now());
create table audit_logs(log_id uuid primary key default gen_random_uuid(),admin_id uuid references auth.users on delete set null,action text not null,entity_type text not null,entity_id text,created_at timestamptz not null default now());

do $$ declare name text; begin
 foreach name in array array['profiles','products','product_variants','product_images','settings','promotions','promotion_products','orders','inventory','order_items','payments','payment_events','addresses','cart_items','wishlist','reviews','returns','refunds','promotion_redemptions','newsletter_subscriptions','notifications','audit_logs'] loop
 execute format('alter table public.%I enable row level security',name);
 execute format('revoke all on public.%I from anon, authenticated',name);
 execute format('grant all on public.%I to service_role',name);
 end loop;
end $$;

create view public_catalogue with(security_invoker=true) as
select coalesce(i.inventory_id,v.variant_id)::text id,p.slug,p.model_name model,p.description,p.screen_size screen,p.processor chip,p.camera,p.release_year as "year",p.is_featured featured,
 v.storage_capacity storage,v.colour,v.condition,coalesce(i.selling_price_override,v.discount_price,v.price) price,
 case when coalesce(i.selling_price_override,v.discount_price,v.price)<v.price then v.price end original,
 v.warranty_months warranty,i.battery_health battery,i.condition_grade grade,
 i.inventory_id is not null available,
 (select im.image_url from product_images im where im.product_id=p.product_id and (im.inventory_id is null or im.inventory_id=i.inventory_id)
  and (im.variant_id is null or im.variant_id=v.variant_id) order by (im.inventory_id is not null) desc,(im.variant_id is not null) desc,im.display_order limit 1) image,
 array(select im.image_url from product_images im where im.product_id=p.product_id and (im.inventory_id is null or im.inventory_id=i.inventory_id)
   and (im.variant_id is null or im.variant_id=v.variant_id) order by im.display_order,im.image_id) images,
 coalesce((select jsonb_agg(jsonb_build_object('rating',r.rating,'comment',r.comment) order by r.created_at desc)
   from (select rating,comment,created_at from reviews where product_id=p.product_id and moderation_status='approved' order by created_at desc limit 20) r),'[]') reviews
from products p join product_variants v using(product_id)
left join inventory i on i.variant_id=v.variant_id and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now()))
where p.is_active;
revoke all on public_catalogue from anon,authenticated;
grant select on public_catalogue to service_role;

create function checkout_devices(p_ids uuid[],p_customer jsonb,p_user uuid,p_token text,p_reserve boolean,p_provider text,p_expected numeric,p_source text)
returns jsonb language plpgsql set search_path=public as $$
declare item record; subtotal numeric(12,2):=0; fee numeric(12,2):=0; discount numeric(12,2):=0; eligible numeric(12,2):=0; total numeric(12,2);
 conf jsonb; promo promotions%rowtype; method text:=p_customer->>'method'; code text:=upper(coalesce(p_customer->>'code',''));
 item_rows jsonb:='[]'; item_row jsonb; order_key uuid; reference text; found_count int:=0;
begin
 if coalesce(cardinality(p_ids),0) not between 1 and 10 then raise exception 'Device unavailable'; end if;
 select value into conf from settings where key='store';
 if method='delivery' and conf->>'delivery_fee' is not null then fee:=(conf->>'delivery_fee')::numeric;
 elsif method<>'collection' or nullif(conf->>'collection_address','') is null then raise exception 'Fulfilment unavailable';
 end if;
 if fee<0 then raise exception 'Fulfilment unavailable'; end if;
 if code<>'' then
  select * into promo from promotions where discount_code=code and is_active and start_date<=now() and (end_date is null or end_date>now()) for update;
  if not found or (promo.usage_limit is not null and promo.usage_limit<=(
   select count(*) from promotion_redemptions r join orders o using(order_id) where r.promotion_id=promo.promotion_id and
   (o.order_status in('payment_confirmed','payment_review','refunded') or (o.order_status='pending_payment' and o.created_at>now()-interval '30 minutes'))
  )) then raise exception 'Invalid promotion'; end if;
 end if;
 for item in
  select i.inventory_id,v.variant_id,p.product_id,p.model_name,v.storage_capacity,v.colour,v.condition,i.battery_health,
   coalesce(i.selling_price_override,v.discount_price,v.price) price
  from inventory i join product_variants v using(variant_id) join products p using(product_id)
  where i.inventory_id=any(p_ids) and p.is_active and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now()))
  order by i.inventory_id for update of i
 loop
  found_count:=found_count+1; subtotal:=subtotal+item.price;item_rows:=item_rows||to_jsonb(item);
  if promo.promotion_id is not null and (not exists(select 1 from promotion_products where promotion_id=promo.promotion_id)
   or exists(select 1 from promotion_products where promotion_id=promo.promotion_id and product_id=item.product_id)) then eligible:=eligible+item.price; end if;
 end loop;
 if found_count<>cardinality(p_ids) then raise exception 'Device unavailable'; end if;
 if promo.promotion_id is not null then
  if eligible=0 then raise exception 'Invalid promotion'; end if;
  discount:=case when promo.discount_type='percentage' then round(eligible*promo.discount_value/100,2) else least(eligible,promo.discount_value) end;
 end if;
 total:=subtotal-discount+fee;
 if total<=0 then raise exception 'Invalid order total'; end if;
 if p_reserve then
  if p_expected is null or total<>p_expected then raise exception 'Review the updated order total'; end if;
  reference:='INO-'||upper(left(replace(gen_random_uuid()::text,'-',''),12));
  insert into orders(order_reference,user_id,customer_name,customer_email,customer_phone,payment_provider,order_source,delivery_method,delivery_address,delivery_fee,subtotal,discount_amount,total_amount,tracking_token_hash,order_notes)
  values(reference,p_user,p_customer->>'name',p_customer->>'email',p_customer->>'phone',p_provider,p_source,method,p_customer->'address',fee,subtotal,discount,total,p_token,p_customer->>'notes') returning order_id into order_key;
  for item_row in select value from jsonb_array_elements(item_rows) loop
   insert into order_items(order_id,inventory_id,variant_id,product_id,product_name_snapshot,product_details_snapshot,unit_price)
   values(order_key,(item_row->>'inventory_id')::uuid,(item_row->>'variant_id')::uuid,(item_row->>'product_id')::uuid,item_row->>'model_name',item_row-'inventory_id'-'variant_id'-'product_id',(item_row->>'price')::numeric);
  end loop;
  update inventory set stock_status='reserved',reserved_order_id=order_key,reserved_until=now()+interval '30 minutes',updated_at=now() where inventory_id=any(p_ids);
  if promo.promotion_id is not null then insert into promotion_redemptions values(promo.promotion_id,order_key); end if;
  insert into notifications(title,message) values('New order',reference);
 end if;
 return jsonb_build_object('subtotal',subtotal,'fee',fee,'discount',discount,'total',total,'reference',reference);
end $$;

create function confirm_payment(p_reference text,p_transaction text,p_amount numeric,p_status text,p_provider text)
returns void language plpgsql set search_path=public as $$
declare target orders%rowtype; secured integer; expected integer; payment_state text;
begin
 select * into target from orders where order_reference=p_reference for update;
 if not found or target.total_amount<>p_amount or target.payment_provider<>p_provider then raise exception 'Payment mismatch'; end if;
 if p_status not in('COMPLETE','CANCELLED','FAILED') then raise exception 'Unknown payment status'; end if;
 insert into payment_events(order_id,payment_provider,transaction_reference,event_status,amount) values(target.order_id,p_provider,p_transaction,p_status,p_amount) on conflict do nothing;
 if not found then
  if not exists(select 1 from payment_events where order_id=target.order_id and payment_provider=p_provider and transaction_reference=p_transaction and event_status=p_status) then raise exception 'Transaction already used'; end if;
  return;
 end if;
 if exists(select 1 from payments where payment_provider=p_provider and transaction_reference=p_transaction and order_id<>target.order_id) then raise exception 'Transaction already used'; end if;
 if p_status='COMPLETE' then
  perform i.inventory_id from inventory i join order_items oi using(inventory_id) where oi.order_id=target.order_id order by i.inventory_id for update of i;
  select count(*) into expected from order_items where order_id=target.order_id;
  select count(*) into secured from inventory where reserved_order_id=target.order_id and stock_status='reserved' and reserved_until>now();
  if target.order_status='pending_payment' and expected=secured and secured>0 then
   update inventory set stock_status='sold',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
   update orders set order_status='payment_confirmed',updated_at=now() where order_id=target.order_id;
   delete from cart_items c using order_items oi where oi.order_id=target.order_id and c.user_id=target.user_id and c.inventory_id=oi.inventory_id;
   payment_state:='confirmed';
  else
   payment_state:='review';
   update orders set order_status='payment_review',updated_at=now() where order_id=target.order_id and order_status not in('payment_confirmed','refunded');
  end if;
 else
  if target.order_status<>'pending_payment' then return; end if;
  payment_state:=case when p_status='FAILED' then 'failed' else 'cancelled' end;
  update orders set order_status=case when p_status='FAILED' then 'payment_failed' else 'cancelled' end,updated_at=now() where order_id=target.order_id;
  update inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
 end if;
 insert into payments(order_id,payment_provider,transaction_reference,amount,payment_status,paid_at)
 values(target.order_id,p_provider,p_transaction,p_amount,payment_state,case when p_status='COMPLETE' then now() end)
 on conflict(payment_provider,transaction_reference) do update set payment_status=excluded.payment_status,paid_at=excluded.paid_at
 where payments.order_id=excluded.order_id and payments.payment_status in('failed','cancelled');
 insert into notifications(user_id,title,message) values(target.user_id,'Payment '||payment_state,target.order_reference);
end $$;
revoke execute on function checkout_devices(uuid[],jsonb,uuid,text,boolean,text,numeric,text), confirm_payment(text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function checkout_devices(uuid[],jsonb,uuid,text,boolean,text,numeric,text), confirm_payment(text,text,numeric,text,text) to service_role;
commit;