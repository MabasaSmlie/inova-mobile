begin;

alter table orders drop constraint orders_order_status_check;
alter table orders add constraint orders_order_status_check check(order_status in(
 'pending_approval','under_review','rejected','pending_payment','payment_expired','payment_confirmed','payment_failed','cancelled','refunded','payment_review'));
alter table orders
 add column approval_status text not null default 'legacy' check(approval_status in('legacy','pending','under_review','approved','rejected')),
 add column approved_by uuid references profiles(user_id),
 add column approved_at timestamptz,
 add column rejected_by uuid references profiles(user_id),
 add column rejected_at timestamptz,
 add column rejection_reason text,
 add column payment_deadline timestamptz,
 add column delivery_fee_pending boolean not null default false,
 add column admin_notes text,
 add column customer_message text,
 add column stock_reserved_at timestamptz,
 add column stock_reservation_expires_at timestamptz,
 add column payment_status text generated always as (case order_status
  when 'payment_confirmed' then 'paid' when 'refunded' then 'refunded'
  when 'payment_review' then 'reconciliation' else 'unpaid' end) stored,
 add constraint approval_required_for_new_payment check(approval_status='legacy' or order_status<>'pending_payment' or (
  approval_status='approved' and not delivery_fee_pending and approved_by is not null and approved_at is not null and payment_deadline is not null
  and stock_reserved_at is not null and stock_reservation_expires_at is not null and stock_reservation_expires_at=payment_deadline));
alter table order_items alter column inventory_id drop not null;
alter table payments add column reconciliation_reference text unique,add column reconciled_at timestamptz;
create index orders_payment_deadline on orders(payment_deadline) where order_status='pending_payment' and approval_status='approved';
create table order_approvals(
 approval_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,
 admin_id uuid not null references profiles(user_id),decision text not null check(decision in('review','approve','reject','note','offer')),
 reason text,created_at timestamptz not null default now()
);
alter table order_approvals enable row level security;
revoke all on order_approvals from public,anon,authenticated;
grant select on order_approvals to service_role;
create table order_revision_offers(
 offer_id uuid primary key default gen_random_uuid(),order_id uuid not null references orders,
 admin_id uuid not null references profiles(user_id),devices uuid[] not null,quote jsonb not null,original_items jsonb not null,
 state text not null default 'open' check(state in('open','superseded','accepted')),
 expires_at timestamptz not null,created_at timestamptz not null default now(),
 accepted_by uuid references profiles(user_id),accepted_at timestamptz
);
create unique index order_one_open_offer on order_revision_offers(order_id) where state='open';
alter table order_revision_offers enable row level security;
revoke all on order_revision_offers from public,anon,authenticated;
grant select on order_revision_offers to service_role;
alter table order_status_history add column previous_status text,
 add column new_status text generated always as (status) stored,
 add column changed_by uuid references profiles(user_id),
 add column change_reason text,
 add column created_at timestamptz generated always as (occurred_at) stored;

create or replace function capture_order_status() returns trigger language plpgsql security definer set search_path='' as $inova$
begin
 if tg_op='INSERT' then
  insert into public.order_status_history(order_id,status,occurred_at) values(new.order_id,'placed',new.created_at),(new.order_id,new.order_status,new.created_at);
 else
  if old.order_status is distinct from new.order_status then
   if new.approval_status='approved' and old.approval_status<>'approved' then
    insert into public.order_status_history(order_id,status,previous_status,changed_by)
    values(new.order_id,'approved',old.order_status,new.approved_by);
   end if;
   insert into public.order_status_history(order_id,status,previous_status,changed_by,change_reason)
   values(new.order_id,new.order_status,case when new.approval_status='approved' and old.approval_status<>'approved'
    then 'approved' else old.order_status end,
    case new.order_status when 'rejected' then new.rejected_by when 'pending_payment' then new.approved_by
     when 'under_review' then nullif(current_setting('inova.order_admin',true),'')::uuid
     when 'cancelled' then nullif(current_setting('inova.order_customer',true),'')::uuid end,
    case when new.order_status='rejected' then new.rejection_reason end);
  end if;
  if old.fulfilment_status is distinct from new.fulfilment_status and new.fulfilment_status<>new.order_status then
   insert into public.order_status_history(order_id,status,previous_status) values(new.order_id,new.fulfilment_status,old.fulfilment_status);
  end if;
 end if;
 return new;
end $inova$;

-- Old pending orders predate recorded approval and can no longer initiate payment.
update orders set order_status='payment_expired',updated_at=now()
 where order_status='pending_payment';
update inventory i set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now()
 where i.stock_status='reserved' and exists(select 1 from orders o where o.order_id=i.reserved_order_id and o.order_status='payment_expired');
drop function checkout_devices(uuid[],jsonb,uuid,text,boolean,text,numeric,text);
create function submit_order_checkout(p_ids uuid[],p_customer jsonb,p_user uuid,p_token text,p_place boolean,p_provider text,p_expected numeric,p_source text)
returns jsonb language plpgsql set search_path=public as $$
declare item record; subtotal numeric(12,2):=0; fee numeric(12,2):=0; fee_pending boolean:=false; discount numeric(12,2):=0; eligible numeric(12,2):=0; total numeric(12,2);
 conf jsonb; promo promotions%rowtype; method text:=p_customer->>'method'; code text:=upper(coalesce(p_customer->>'code',''));
 item_rows jsonb:='[]'; item_row jsonb; order_key uuid; reference text; submitted_at timestamptz; found_count int:=0;
begin
 if p_source is distinct from 'website' then raise exception 'Website order required'; end if;
 if p_source='website' and not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then
  raise exception 'Verified customer account required';
 end if;
 if coalesce(cardinality(p_ids),0) not between 1 and 10 then raise exception 'Device unavailable'; end if;
 select value into conf from settings where key='store';
 if method='delivery' then
  fee_pending:=conf->>'delivery_fee' is null;
  fee:=coalesce((conf->>'delivery_fee')::numeric,0);
 elsif method<>'collection' or nullif(conf->>'collection_address','') is null then raise exception 'Fulfilment unavailable';
 end if;
 if fee<0 then raise exception 'Fulfilment unavailable'; end if;
 if code<>'' then
  select * into promo from promotions where discount_code=code and is_active and start_date<=now() and (end_date is null or end_date>now()) for update;
  if not found or (promo.usage_limit is not null and promo.usage_limit<=(
   select count(*) from promotion_redemptions r join orders o using(order_id) where r.promotion_id=promo.promotion_id and
   (o.order_status in('payment_confirmed','payment_review','refunded') or (o.order_status='pending_payment' and coalesce(o.payment_deadline,o.created_at+interval '30 minutes')>now()))
  )) then raise exception 'Invalid promotion'; end if;
 end if;
 for item in
  select coalesce(i.inventory_id,v.variant_id) selection_id,i.inventory_id,v.variant_id,p.product_id,p.model_name,
   v.storage_capacity,v.colour,v.condition,i.battery_health,i.condition_grade,coalesce(i.selling_price_override,v.discount_price,v.price) price
  from product_variants v join products p using(product_id)
  left join inventory i on i.variant_id=v.variant_id and i.inventory_id=any(p_ids)
  where (i.inventory_id is not null and p.is_active and (i.stock_status='available'
      or (i.stock_status='reserved' and i.reserved_until<=now())
      or p_source='website' and i.stock_status='reserved'))
   or (p_source='website' and i.inventory_id is null and v.variant_id=any(p_ids) and (p.is_active or v.sku like 'DEV-%'))
  order by coalesce(i.inventory_id,v.variant_id) loop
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
 if p_place then
  if p_expected is null or total<>p_expected then raise exception 'Review the updated order total'; end if;
  reference:='INO-'||upper(left(replace(gen_random_uuid()::text,'-',''),12));
  insert into orders(order_reference,user_id,customer_name,customer_email,customer_phone,payment_provider,order_source,delivery_method,delivery_address,delivery_fee,delivery_fee_pending,subtotal,discount_amount,total_amount,tracking_token_hash,order_notes,order_status,approval_status)
  values(reference,p_user,p_customer->>'name',p_customer->>'email',p_customer->>'phone',p_provider,p_source,method,p_customer->'address',fee,fee_pending,subtotal,discount,total,p_token,p_customer->>'notes','pending_approval','pending') returning order_id,created_at into order_key,submitted_at;
  for item_row in select value from jsonb_array_elements(item_rows) loop
   insert into order_items(order_id,inventory_id,variant_id,product_id,product_name_snapshot,product_details_snapshot,unit_price)
   values(order_key,null,(item_row->>'variant_id')::uuid,(item_row->>'product_id')::uuid,item_row->>'model_name',item_row-'inventory_id'-'variant_id'-'product_id'-'selection_id',(item_row->>'price')::numeric);
  end loop;
  delete from cart_items where user_id=p_user and inventory_id=any(p_ids);
  if promo.promotion_id is not null then insert into promotion_redemptions values(promo.promotion_id,order_key); end if;

 end if;
 return jsonb_build_object('subtotal',subtotal,'fee',fee,'fee_pending',fee_pending,'discount',discount,'total',total,'reference',reference,'created_at',submitted_at);
end $$;
revoke execute on function submit_order_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text) from public,anon,authenticated;
grant execute on function submit_order_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text) to service_role;



create function manage_order_approval(p_order uuid,p_admin uuid,p_action text,p_devices uuid[],p_reason text,p_message text,p_notes text)
returns void language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype; line order_items%rowtype; hours integer; deadline timestamptz;
 selected uuid[]:=coalesce(p_devices,'{}'); assigned uuid[]:='{}'; matching uuid; promo promotions%rowtype;
begin
 if not exists(select 1 from profiles p join auth.users u on u.id=p.user_id where p.user_id=p_admin and p.role='admin' and u.email_confirmed_at is not null)
  then raise exception 'Administrator access required'; end if;
 perform set_config('inova.order_admin',p_admin::text,true);
 select * into target from orders where order_id=p_order for update;
 if not found or target.order_source<>'website' or target.approval_status='legacy' then raise exception 'Order unavailable for review'; end if;
 if p_action not in('review','approve','reject','note') then raise exception 'Invalid review action'; end if;
 if p_action<>'note' and target.order_status not in('pending_approval','under_review') then raise exception 'Order is no longer pending approval'; end if;
 if p_action in('approve','reject') then
  update order_revision_offers set state='superseded' where order_id=p_order and state='open';
 end if;
 if p_action='approve' then
  if target.delivery_fee_pending then raise exception 'Confirm the delivery fee in Website settings and send a revised offer'; end if;
  if cardinality(selected)<>(select count(*) from order_items where order_id=p_order)
    or cardinality(selected)<>(select count(distinct id) from unnest(selected) as devices(id)) then raise exception 'Select one distinct device for each line'; end if;
  select pr.* into promo from promotions pr join promotion_redemptions r using(promotion_id)
   where r.order_id=p_order for update of pr;
  if found and promo.usage_limit is not null and promo.usage_limit<=(
   select count(*) from promotion_redemptions r join orders o using(order_id) where r.promotion_id=promo.promotion_id and o.order_id<>p_order
    and (o.order_status in('payment_confirmed','payment_review','refunded') or
     (o.order_status='pending_payment' and coalesce(o.payment_deadline,o.created_at+interval '30 minutes')>now()))
  ) then raise exception 'Promotion limit reached. Ask the customer to place a new order'; end if;
  perform i.inventory_id from inventory i where i.inventory_id=any(selected) order by i.inventory_id for update;
  perform v.variant_id from product_variants v join products p using(product_id)
   where v.variant_id in(select i.variant_id from inventory i where i.inventory_id=any(selected))
   order by v.variant_id for share of v,p;
  if cardinality(selected)<>(select count(*) from inventory where inventory_id=any(selected) and stock_status='available') then
   raise exception 'Selected stock is no longer available'; end if;
  for line in select * from order_items where order_id=p_order order by
   (product_details_snapshot->>'condition_grade' is not null) desc,
   (product_details_snapshot->>'battery_health')::int desc nulls last,item_id loop
   select i.inventory_id into matching from inventory i join product_variants v using(variant_id) join products p using(product_id)
    where i.inventory_id=any(selected) and not(i.inventory_id=any(assigned)) and i.variant_id=line.variant_id
      and coalesce(i.selling_price_override,v.discount_price,v.price)=line.unit_price
      and p.model_name=line.product_name_snapshot
      and v.storage_capacity=(line.product_details_snapshot->>'storage_capacity')::int
      and v.colour=line.product_details_snapshot->>'colour' and v.condition=line.product_details_snapshot->>'condition'
      and (line.product_details_snapshot->>'condition_grade' is null or i.condition_grade=line.product_details_snapshot->>'condition_grade')
      and (line.product_details_snapshot->>'battery_health' is null
       or i.battery_health >= (line.product_details_snapshot->>'battery_health')::int)
    order by i.inventory_id limit 1;
   if not found then raise exception 'Selected stock differs from the requested specifications or price'; end if;
   update order_items set inventory_id=matching where item_id=line.item_id;
   assigned:=array_append(assigned,matching);
  end loop;
  select coalesce((value->>'payment_window_hours')::int,24) into hours from settings where key='store';
  hours:=greatest(1,least(coalesce(hours,24),168));
  deadline:=now()+make_interval(hours=>hours);
  update inventory set stock_status='reserved',reserved_order_id=p_order,reserved_until=deadline,updated_at=now() where inventory_id=any(assigned);
  update orders set approval_status='approved',order_status='pending_payment',approved_by=p_admin,approved_at=now(),
   payment_deadline=deadline,stock_reserved_at=now(),stock_reservation_expires_at=deadline where order_id=p_order;
 elsif p_action='reject' then
  if nullif(trim(p_reason),'') is null then raise exception 'Enter a rejection reason'; end if;
  update orders set approval_status='rejected',order_status='rejected',rejected_by=p_admin,rejected_at=now(),rejection_reason=trim(p_reason) where order_id=p_order;
 elsif p_action='review' then
  update orders set approval_status='under_review',order_status='under_review' where order_id=p_order;
 end if;
 update orders set admin_notes=coalesce(p_notes,admin_notes),customer_message=coalesce(p_message,customer_message),updated_at=now() where order_id=p_order;
 insert into order_approvals(order_id,admin_id,decision,reason) values(p_order,p_admin,p_action,p_reason);
 insert into audit_logs(admin_id,action,entity_type,entity_id) values(p_admin,p_action,'order_approval',target.order_reference);
 if p_action='note' and nullif(p_message,'') is not null then
  insert into notifications(user_id,title,message) values(target.user_id,'Order message · '||target.order_reference,p_message);
 end if;
end $inova$;

create function order_offer_quote(p_devices uuid[],p_fee numeric) returns jsonb
language sql stable set search_path=public as $inova$
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object(
  'model',p.model_name,'storage',v.storage_capacity,'colour',v.colour,'condition',v.condition,
  'battery',i.battery_health,'unit_price',coalesce(i.selling_price_override,v.discount_price,v.price)) order by i.inventory_id),'[]'),
  'subtotal',coalesce(sum(coalesce(i.selling_price_override,v.discount_price,v.price)),0),
  'delivery_fee',p_fee,'discount',0,'total',coalesce(sum(coalesce(i.selling_price_override,v.discount_price,v.price)),0)+p_fee)
 from inventory i join product_variants v using(variant_id) join products p using(product_id)
 where i.inventory_id=any(p_devices) and i.stock_status='available' and p.is_active;
$inova$;

create function propose_order_offer(p_order uuid,p_admin uuid,p_devices uuid[],p_message text,p_notes text)
returns void language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype; proposal jsonb; original jsonb; offer uuid; fee numeric;
begin
 if not exists(select 1 from profiles p join auth.users u on u.id=p.user_id where p.user_id=p_admin and p.role='admin' and u.email_confirmed_at is not null)
  then raise exception 'Administrator access required'; end if;
 select * into target from orders where order_id=p_order for update;
 if not found or target.order_status not in('pending_approval','under_review') then raise exception 'Order is no longer pending approval'; end if;
 select jsonb_agg(to_jsonb(oi) order by item_id) into original from order_items oi where order_id=p_order;
 fee:=target.delivery_fee;
 if target.delivery_fee_pending then
  select (value->>'delivery_fee')::numeric into fee from settings where key='store';
  if fee is null or fee<0 then raise exception 'Set a delivery fee in Website settings before sending the offer'; end if;
 end if;
 proposal:=order_offer_quote(p_devices,fee);
 if coalesce(cardinality(p_devices),0)<>coalesce(jsonb_array_length(original),0) or
    coalesce(cardinality(p_devices),0)<>jsonb_array_length(proposal->'items') or cardinality(p_devices)=0 then
  raise exception 'Select one distinct available device for each line';
 end if;
 update order_revision_offers set state='superseded' where order_id=p_order and state='open';
 insert into order_revision_offers(order_id,admin_id,devices,quote,original_items,expires_at)
 values(p_order,p_admin,p_devices,proposal,original,now()+interval '24 hours') returning offer_id into offer;
 perform set_config('inova.order_admin',p_admin::text,true);
 update orders set approval_status='under_review',order_status='under_review',customer_message=coalesce(p_message,customer_message),
  admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where order_id=p_order;
 insert into order_approvals(order_id,admin_id,decision,reason) values(p_order,p_admin,'offer',offer::text);
 insert into audit_logs(admin_id,action,entity_type,entity_id) values(p_admin,'offer','order_approval',target.order_reference);
 insert into notifications(user_id,title,message) values(target.user_id,'Revised order offer',target.order_reference||' · Review the proposed specifications and price in My Orders.');
 insert into email_outbox(order_id,event_type,recipient,subject,body)
 values(p_order,'offer_'||offer,target.customer_email,'Revised iNova Mobile order offer',target.order_reference||' · Review the proposed specifications and price in My Orders.');
end $inova$;

create function accept_order_offer(p_offer uuid,p_user uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype; offer order_revision_offers%rowtype; line record; device record; ordinal integer:=0;
begin
 select o.* into target from orders o join order_revision_offers r using(order_id) where r.offer_id=p_offer and o.user_id=p_user for update of o;
 if not found or target.order_status<>'under_review' or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null)
  then raise exception 'Offer is no longer available'; end if;
 select * into offer from order_revision_offers where offer_id=p_offer and state='open' and expires_at>clock_timestamp() for update;
 if not found then raise exception 'Offer is no longer available'; end if;
 perform i.inventory_id from inventory i where i.inventory_id=any(offer.devices) order by i.inventory_id for update;
 perform v.variant_id from product_variants v join products p using(product_id)
  where v.variant_id in(select i.variant_id from inventory i where i.inventory_id=any(offer.devices)) order by v.variant_id for share of v,p;
 if order_offer_quote(offer.devices,(offer.quote->>'delivery_fee')::numeric) is distinct from offer.quote then
  raise exception 'Offered stock or price changed. Ask the store for a new offer';
 end if;
 for line in select item_id from order_items where order_id=target.order_id order by item_id loop
  ordinal:=ordinal+1;
  select v.variant_id,p.product_id,p.model_name,v.storage_capacity,v.colour,v.condition,i.battery_health,
    coalesce(i.selling_price_override,v.discount_price,v.price) price into device
  from inventory i join product_variants v using(variant_id) join products p using(product_id)
  where i.inventory_id=any(offer.devices) order by i.inventory_id offset ordinal-1 limit 1;
  update order_items set variant_id=device.variant_id,product_id=device.product_id,product_name_snapshot=device.model_name,
   product_details_snapshot=jsonb_build_object('storage_capacity',device.storage_capacity,'colour',device.colour,
    'condition',device.condition,'battery_health',device.battery_health),unit_price=device.price
   where item_id=line.item_id;
 end loop;
 delete from promotion_redemptions where order_id=target.order_id;
 update orders set subtotal=(offer.quote->>'subtotal')::numeric,delivery_fee=(offer.quote->>'delivery_fee')::numeric,
  delivery_fee_pending=false,discount_amount=0,total_amount=(offer.quote->>'total')::numeric where order_id=target.order_id;
 update order_revision_offers set state='accepted',accepted_by=p_user,accepted_at=now() where offer_id=p_offer;
 perform manage_order_approval(target.order_id,offer.admin_id,'approve',offer.devices,null,null,null);
end $inova$;

revoke execute on function order_offer_quote(uuid[],numeric),propose_order_offer(uuid,uuid,uuid[],text,text),
 accept_order_offer(uuid,uuid) from public,anon,authenticated;
grant execute on function propose_order_offer(uuid,uuid,uuid[],text,text),accept_order_offer(uuid,uuid) to service_role;

create function payable_order(p_reference text,p_user uuid,p_provider text)
returns table(order_reference text,total_amount numeric,customer_name text,customer_email text)
language sql stable security definer set search_path=public,pg_temp as $inova$
 select o.order_reference,o.total_amount,o.customer_name,o.customer_email
 from orders o join auth.users u on u.id=o.user_id
 where o.order_reference=p_reference and o.user_id=p_user and u.email_confirmed_at is not null
 and o.order_status='pending_payment' and o.approval_status='approved' and o.approved_by is not null
 and o.payment_status='unpaid' and o.payment_provider=p_provider and o.payment_deadline>now()
 and exists(select 1 from order_items oi where oi.order_id=o.order_id)
 and not exists(select 1 from order_items oi left join inventory i on i.inventory_id=oi.inventory_id
  and i.stock_status='reserved' and i.reserved_order_id=o.order_id and i.reserved_until>now()
  where oi.order_id=o.order_id and i.inventory_id is null);
$inova$;

create function cancel_unpaid_order(p_reference text,p_user uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype;
begin
 select * into target from orders where order_reference=p_reference and user_id=p_user for update;
 if not found or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null)
  or target.approval_status='legacy' or target.order_status not in('pending_approval','under_review','pending_payment')
  or (target.order_status='pending_payment' and target.payment_deadline<=clock_timestamp())
  then raise exception 'Order cannot be cancelled'; end if;
 perform set_config('inova.order_customer',p_user::text,true);
 update orders set order_status='cancelled',fulfilment_status='cancelled',updated_at=now() where order_id=target.order_id;
 update inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
 insert into notifications(title,message) values('Customer cancelled order',target.order_reference);
 insert into email_outbox(order_id,event_type,subject,body)
 values(target.order_id,'admin_cancellation','Customer cancelled order',target.order_reference);
end $inova$;

create function maintain_order_deadlines() returns integer
language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype; expired integer:=0;
begin
 for target in select * from orders where approval_status='approved' and order_status='pending_payment'
  and payment_deadline<=now() order by payment_deadline limit 200 for update skip locked
 loop
  update orders set order_status='payment_expired',updated_at=now() where order_id=target.order_id;
  update inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
  expired:=expired+1;
 end loop;
 with reminders as (
  insert into email_outbox(order_id,event_type,recipient,subject,body)
  select order_id,'payment_deadline_reminder',customer_email,'Payment deadline approaching',
   order_reference||' expires at '||to_char(payment_deadline at time zone 'Africa/Johannesburg','DD Mon YYYY HH24:MI')||' SAST. Open My Orders to pay.'
  from orders where approval_status='approved' and order_status='pending_payment'
   and payment_deadline>now() and payment_deadline<=now()+interval '2 hours'
  on conflict(order_id,event_type) do nothing returning order_id,subject,body
 )
 insert into notifications(user_id,title,message) select o.user_id,r.subject,r.body from reminders r join orders o using(order_id);
 return expired;
end $inova$;

revoke execute on function manage_order_approval(uuid,uuid,text,uuid[],text,text,text),payable_order(text,uuid,text),
 cancel_unpaid_order(text,uuid),maintain_order_deadlines() from public,anon,authenticated;
grant execute on function manage_order_approval(uuid,uuid,text,uuid[],text,text,text),payable_order(text,uuid,text),
 cancel_unpaid_order(text,uuid),maintain_order_deadlines() to service_role;

create function reconcile_order_refund(p_payment uuid,p_admin uuid,p_reference text) returns void
language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target payments%rowtype; target_order uuid;
begin
 if not exists(select 1 from profiles p join auth.users u on u.id=p.user_id where p.user_id=p_admin and p.role='admin' and u.email_confirmed_at is not null)
  then raise exception 'Administrator access required'; end if;
 select order_id into target_order from payments where payment_id=p_payment;
 perform order_id from orders where order_id=target_order for update;
 select * into target from payments where payment_id=p_payment for update;
 if not found or target.payment_status<>'review' or target.reconciled_at is not null or nullif(trim(p_reference),'') is null
  then raise exception 'Invalid reconciliation refund'; end if;
 update payments set reconciled_at=now(),reconciliation_reference=trim(p_reference) where payment_id=p_payment;
 update orders set order_status='refunded',updated_at=now() where order_id=target_order and order_status='payment_review'
  and not exists(select 1 from payments where order_id=target_order and payment_status='review' and reconciled_at is null);
 insert into audit_logs(admin_id,action,entity_type,entity_id) values(p_admin,'record_reconciliation_refund','payment',p_payment::text);
end $inova$;
revoke execute on function reconcile_order_refund(uuid,uuid,text) from public,anon,authenticated;
grant execute on function reconcile_order_refund(uuid,uuid,text) to service_role;
create or replace function confirm_payment(p_reference text,p_transaction text,p_amount numeric,p_status text,p_provider text)
returns void language plpgsql set search_path=public as $$
declare target orders%rowtype; secured integer; expected integer; payment_state text;
begin
 select * into target from orders where order_reference=p_reference for update;
 if not found or target.total_amount<>p_amount or target.payment_provider<>p_provider then raise exception 'Payment mismatch'; end if;
 if p_status not in('COMPLETE','CANCELLED','FAILED') then raise exception 'Unknown payment status'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_transaction,0));
 insert into payment_events(order_id,payment_provider,transaction_reference,event_status,amount) values(target.order_id,p_provider,p_transaction,p_status,p_amount) on conflict do nothing;
 if not found then
  if not exists(select 1 from payment_events where order_id=target.order_id and payment_provider=p_provider and transaction_reference=p_transaction and event_status=p_status) then raise exception 'Transaction already used'; end if;
  return;
 end if;
 if exists(select 1 from payments where payment_provider=p_provider and transaction_reference=p_transaction and order_id<>target.order_id) then raise exception 'Transaction already used'; end if;
 if p_status='COMPLETE' then
  perform i.inventory_id from inventory i join order_items oi using(inventory_id) where oi.order_id=target.order_id order by i.inventory_id for update of i;
  select count(*) into expected from order_items where order_id=target.order_id;
  select count(*) into secured from inventory where reserved_order_id=target.order_id and stock_status='reserved' and reserved_until>clock_timestamp();
  if target.order_status='pending_payment' and expected=secured and secured>0
   and target.approval_status='approved' and target.payment_deadline>clock_timestamp() then
   update inventory set stock_status='sold',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
   update orders set order_status='payment_confirmed',updated_at=now() where order_id=target.order_id;
   delete from cart_items c using order_items oi where oi.order_id=target.order_id and c.user_id=target.user_id and c.inventory_id=oi.inventory_id;
   payment_state:='confirmed';
  else
   payment_state:='review';
   update orders set order_status='payment_review',updated_at=now() where order_id=target.order_id and order_status not in('payment_confirmed','refunded');
   update inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
   insert into notifications(title,message) values('Payment requires reconciliation',target.order_reference);
  end if;
 else
  if target.order_status<>'pending_payment' then return; end if;
  payment_state:=case when p_status='FAILED' then 'failed' else 'cancelled' end;
  if target.approval_status='legacy' then
   update orders set order_status=case when p_status='FAILED' then 'payment_failed' else 'cancelled' end,updated_at=now() where order_id=target.order_id;
   update inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now() where reserved_order_id=target.order_id;
  end if;
 end if;
 insert into payments(order_id,payment_provider,transaction_reference,amount,payment_status,paid_at)
 values(target.order_id,p_provider,p_transaction,p_amount,payment_state,case when p_status='COMPLETE' then now() end)
 on conflict(payment_provider,transaction_reference) do update set payment_status=excluded.payment_status,paid_at=excluded.paid_at
 where payments.order_id=excluded.order_id and payments.payment_status in('failed','cancelled');
 if payment_state in('failed','cancelled','review') then
  insert into notifications(user_id,title,message) values(target.user_id,'Payment '||payment_state,target.order_reference);
 end if;
end $$;


create or replace function enqueue_order_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $inova$
declare event text; heading text; message text; admin_heading text;
begin
 if tg_op='INSERT' then
  event:='order_received';
  heading:='Order received';
  message:=case when new.order_status='pending_approval' then 'Your order is pending stock review.' else 'Your order is awaiting payment.' end;
  admin_heading:='New iNova Mobile order';
 elsif new.order_status<>old.order_status then
  event:='payment_'||new.order_status;
  case new.order_status
   when 'under_review' then heading:='Stock review'; message:='We are checking availability for your order.';
   when 'pending_payment' then heading:='Order approved · payment required';
    message:='Good news! Your iNova Mobile order has been approved. Your requested iPhone is available. Please log in to your account and complete your payment.';
   when 'rejected' then heading:='Order rejected';
    message:='Unfortunately, your requested iPhone is currently unavailable. Your order could not be approved. No payment has been taken. Please browse our available products or contact customer support.';
   when 'payment_expired' then heading:='Payment expired'; message:='The payment deadline passed. You can place a new order.'; admin_heading:=heading;
   when 'payment_confirmed' then heading:='Payment confirmed'; message:='Verified payment received. Amount paid: ZAR '||new.total_amount||'.'; admin_heading:=heading;
   when 'payment_review' then heading:='Payment under review'; message:='Your payment requires reconciliation. Please contact support.'; admin_heading:=heading;
   when 'cancelled' then heading:='Order cancelled'; message:='Your order was cancelled.';
   when 'refunded' then heading:='Order refunded'; message:='Your order was refunded.';
   else null;
  end case;
 elsif new.fulfilment_status<>old.fulfilment_status then
  event:='fulfilment_'||new.fulfilment_status;
  heading:='Fulfilment update';
  message:='Your order is '||replace(new.fulfilment_status,'_',' ')||'.';
  if nullif(new.tracking_number,'') is not null then message:=message||' Courier tracking: '||new.tracking_number||'.'; end if;
 end if;
 if heading is not null and new.user_id is not null then
  insert into notifications(user_id,title,message) values(new.user_id,heading||' · '||new.order_reference,message);
 end if;
 if admin_heading is not null then
  insert into notifications(title,message) values(admin_heading,new.order_reference);
 end if;
 if heading is not null then
  insert into email_outbox(order_id,event_type,recipient,subject,body)
  values(new.order_id,event,new.customer_email,heading,new.order_reference||' · '||message||' Open My Orders for details.')
  on conflict(order_id,event_type) do nothing;
 end if;
 if admin_heading is not null then
  insert into email_outbox(order_id,event_type,subject,body)
  values(new.order_id,'admin_'||event,admin_heading,new.order_reference||' · '||message)
  on conflict(order_id,event_type) do nothing;
 end if;
 return new;
end $inova$;

create function order_approval_counts() returns jsonb language sql stable set search_path=public as $inova$
 select jsonb_build_object(
  'total_order_requests',count(*) filter(where approval_status<>'legacy'),
  'pending_approvals',count(*) filter(where order_status='pending_approval'),
  'under_review',count(*) filter(where order_status='under_review'),
  'approved_orders',count(*) filter(where approval_status='approved'),
  'rejected_orders',count(*) filter(where approval_status='rejected'),
  'awaiting_payment',count(*) filter(where order_status='pending_payment' and approval_status='approved'),
  'expired_payments',count(*) filter(where order_status='payment_expired'),
  'paid_orders',count(*) filter(where order_status='payment_confirmed' and payment_provider='payfast'),
  'reserved_inventory',(select count(*) from inventory where stock_status='reserved'),
  'sold_inventory',(select count(*) from inventory where stock_status='sold')) from orders;
$inova$;
create function available_approval_inventory(p_variants uuid[])
returns table(inventory_id uuid,variant_id uuid,sku text,price numeric,battery_health int,description text)
language sql stable set search_path=public as $inova$
 select i.inventory_id,i.variant_id,i.sku,coalesce(i.selling_price_override,v.discount_price,v.price),i.battery_health,
  p.model_name||' · '||v.storage_capacity||'GB · '||v.colour||' · '||v.condition
 from inventory i join product_variants v using(variant_id) join products p using(product_id)
 where (i.variant_id=any(p_variants) or p_variants is null and p.is_active) and i.stock_status='available'
 order by i.sku limit 1000;
$inova$;
revoke execute on function available_approval_inventory(uuid[]) from public,anon,authenticated;
grant execute on function available_approval_inventory(uuid[]) to service_role;
revoke execute on function order_approval_counts() from public,anon,authenticated;
grant execute on function order_approval_counts() to service_role;

-- Supabase projects with pg_cron enabled run this independently of browser traffic.
do $inova$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') and to_regprocedure('cron.schedule(text,text,text)') is null then
  begin
   create extension if not exists pg_cron;
  exception when insufficient_privilege or feature_not_supported or object_not_in_prerequisite_state then
   raise notice 'Configure the protected order maintenance endpoint using an external scheduler';
  end;
 end if;
 if to_regprocedure('cron.schedule(text,text,text)') is not null then
  perform cron.schedule('inova-order-deadlines','*/5 * * * *','select public.maintain_order_deadlines()');
 end if;
end $inova$;
commit;
