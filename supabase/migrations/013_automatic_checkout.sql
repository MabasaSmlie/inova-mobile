begin;
alter table orders drop constraint orders_approval_status_check;
alter table orders add constraint orders_approval_status_check check(approval_status in('legacy','pending','under_review','approved','rejected','automatic'));
alter table orders drop constraint approval_required_for_new_payment;
alter table orders add constraint reservation_required_for_new_payment check(approval_status='legacy' or order_status<>'pending_payment' or (
 approval_status in('automatic','approved') and not delivery_fee_pending and payment_deadline is not null
 and stock_reserved_at is not null and stock_reservation_expires_at=payment_deadline));
create index order_automatic_deadlines on orders(payment_deadline) where order_status='pending_payment' and approval_status='automatic';
-- Retain historical decisions while closing outstanding unpaid review requests.
update orders set order_status='cancelled',fulfilment_status='cancelled',updated_at=now() where order_status in('pending_approval','under_review');
update order_revision_offers set state='superseded' where state='open';
revoke execute on function manage_order_approval(uuid,uuid,text,uuid[],text,text,text),
 propose_order_offer(uuid,uuid,uuid[],text,text),accept_order_offer(uuid,uuid) from service_role;

revoke execute on function submit_order_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text) from service_role;
create function start_stock_checkout(p_ids uuid[],p_customer jsonb,p_user uuid,p_token text,p_place boolean,p_provider text,p_expected numeric,p_source text)
returns jsonb language plpgsql set search_path=public as $$
declare item record; subtotal numeric(12,2):=0; fee numeric(12,2):=0; fee_pending boolean:=false; discount numeric(12,2):=0; eligible numeric(12,2):=0; total numeric(12,2);
 conf jsonb; promo promotions%rowtype; method text:=p_customer->>'method'; code text:=upper(coalesce(p_customer->>'code',''));
 item_rows jsonb:='[]'; item_row jsonb; order_key uuid; reference text; submitted_at timestamptz; deadline timestamptz; found_count int:=0;
begin
 if p_source is distinct from 'website' then raise exception 'Website order required'; end if;
 if p_source='website' and not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then
  raise exception 'Verified customer account required';
 end if;
 if coalesce(cardinality(p_ids),0) not between 1 and 10 then raise exception 'Device unavailable'; end if;
 select value into conf from settings where key='store';
 if method='delivery' then
  if conf->>'delivery_fee' is null then raise exception 'Fulfilment unavailable'; end if;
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
  select i.inventory_id,v.variant_id,p.product_id,p.model_name,v.storage_capacity,v.colour,v.condition,
   i.battery_health,i.condition_grade,coalesce(i.selling_price_override,v.discount_price,v.price) price
  from inventory i join product_variants v using(variant_id) join products p using(product_id)
  where i.inventory_id=any(p_ids) and i.stock_status='available' and p.is_active
   and exists(select 1 from public_catalogue d where d.id=i.inventory_id::text and d.available)
  order by i.inventory_id for update of i for share of v,p loop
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
  deadline:=clock_timestamp()+make_interval(mins=>greatest(5,least(120,coalesce((conf->>'reservation_minutes')::int,30))));
  reference:='INO-'||upper(left(replace(gen_random_uuid()::text,'-',''),12));
  insert into orders(order_reference,user_id,customer_name,customer_email,customer_phone,payment_provider,order_source,delivery_method,delivery_address,delivery_fee,delivery_fee_pending,subtotal,discount_amount,total_amount,tracking_token_hash,order_notes,order_status,approval_status,payment_deadline,stock_reserved_at,stock_reservation_expires_at)
  values(reference,p_user,p_customer->>'name',p_customer->>'email',p_customer->>'phone',p_provider,p_source,method,p_customer->'address',fee,fee_pending,subtotal,discount,total,p_token,p_customer->>'notes','pending_payment','automatic',deadline,clock_timestamp(),deadline) returning order_id,created_at into order_key,submitted_at;
  for item_row in select value from jsonb_array_elements(item_rows) loop
   insert into order_items(order_id,inventory_id,variant_id,product_id,product_name_snapshot,product_details_snapshot,unit_price)
   values(order_key,(item_row->>'inventory_id')::uuid,(item_row->>'variant_id')::uuid,(item_row->>'product_id')::uuid,item_row->>'model_name',item_row-'inventory_id'-'variant_id'-'product_id'-'selection_id',(item_row->>'price')::numeric);
  end loop;
  update inventory set stock_status='reserved',reserved_order_id=order_key,reserved_until=deadline,updated_at=now() where inventory_id=any(p_ids);
  delete from cart_items where user_id=p_user and inventory_id=any(p_ids);
  if promo.promotion_id is not null then insert into promotion_redemptions values(promo.promotion_id,order_key); end if;

 end if;
 return jsonb_build_object('subtotal',subtotal,'fee',fee,'fee_pending',fee_pending,'discount',discount,'total',total,'reference',reference,'created_at',submitted_at);
end $$;
revoke execute on function start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text) from public,anon,authenticated;
grant execute on function start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text) to service_role;

create or replace function payable_order(p_reference text,p_user uuid,p_provider text)
returns table(order_reference text,total_amount numeric,customer_name text,customer_email text)
language sql stable security definer set search_path=public,pg_temp as $inova$
 select o.order_reference,o.total_amount,o.customer_name,o.customer_email
 from orders o join auth.users u on u.id=o.user_id
 where o.order_reference=p_reference and o.user_id=p_user and u.email_confirmed_at is not null
 and o.order_status='pending_payment' and o.approval_status in('automatic','approved')
 and o.payment_status='unpaid' and o.payment_provider=p_provider and o.payment_deadline>now()
 and exists(select 1 from order_items oi where oi.order_id=o.order_id)
 and not exists(select 1 from order_items oi left join inventory i on i.inventory_id=oi.inventory_id
  and i.stock_status='reserved' and i.reserved_order_id=o.order_id and i.reserved_until>now()
  where oi.order_id=o.order_id and i.inventory_id is null);
$inova$;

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
   and target.approval_status in('automatic','approved') and target.payment_deadline>clock_timestamp() then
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

create or replace function maintain_order_deadlines() returns integer
language plpgsql security definer set search_path=public,pg_temp as $inova$
declare target orders%rowtype; expired integer:=0;
begin
 for target in select * from orders where approval_status in('automatic','approved') and order_status='pending_payment'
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
  from orders where approval_status in('automatic','approved') and order_status='pending_payment'
   and payment_deadline>now() and payment_deadline<=now()+interval '2 hours'
  on conflict(order_id,event_type) do nothing returning order_id,subject,body
 )
 insert into notifications(user_id,title,message) select o.user_id,r.subject,r.body from reminders r join orders o using(order_id);
 return expired;
end $inova$;

create or replace function cancel_unpaid_order(p_reference text,p_user uuid) returns void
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

create or replace function enqueue_order_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $inova$
declare event text; heading text; message text; admin_heading text;
begin
 if tg_op='INSERT' then
  event:='order_received';
  heading:='Order received';
  message:=case when new.order_status='pending_approval' then 'Your order is pending stock review.' else 'Your order is awaiting payment.' end;
  if new.order_status<>'pending_payment' then admin_heading:='New iNova Mobile order'; end if;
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

commit;
