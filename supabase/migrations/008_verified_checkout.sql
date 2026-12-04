begin;
alter table orders add constraint website_order_requires_account check (order_source<>'website' or user_id is not null) not valid;
create table terms_acceptances(user_id uuid primary key references auth.users on delete cascade, terms_version text not null, privacy_version text not null, accepted_at timestamptz not null default now());
alter table terms_acceptances enable row level security;
revoke all on terms_acceptances from anon, authenticated;
grant select on terms_acceptances to service_role;
create or replace function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(user_id,full_name,email,phone_number) values(new.id,left(new.raw_user_meta_data->>'full_name',120),new.email,left(new.raw_user_meta_data->>'phone_number',20));
 if new.raw_user_meta_data->>'store_terms'='true' and new.raw_user_meta_data->>'store_privacy'='true' then
  insert into public.terms_acceptances(user_id,terms_version,privacy_version) values(new.id,'1','1');
 end if;
 return new;
end $$;
create or replace function checkout_devices(p_ids uuid[],p_customer jsonb,p_user uuid,p_token text,p_reserve boolean,p_provider text,p_expected numeric,p_source text)
returns jsonb language plpgsql set search_path=public as $$
declare item record; subtotal numeric(12,2):=0; fee numeric(12,2):=0; discount numeric(12,2):=0; eligible numeric(12,2):=0; total numeric(12,2);
 conf jsonb; promo promotions%rowtype; method text:=p_customer->>'method'; code text:=upper(coalesce(p_customer->>'code',''));
 item_rows jsonb:='[]'; item_row jsonb; order_key uuid; reference text; found_count int:=0;
begin
 if p_source='website' and not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then
  raise exception 'Verified customer account required';
 end if;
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
commit;
