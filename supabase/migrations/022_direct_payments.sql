begin;

drop function if exists public.accept_order_offer(uuid,uuid);
drop function if exists public.propose_order_offer(uuid,uuid,uuid[],text,text,text);
drop function if exists public.order_offer_quote(uuid[],numeric);
drop function if exists public.manage_order_approval(uuid,uuid,text,uuid[],text,text,text);
drop function if exists public.submit_order_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text);
drop function if exists public.order_approval_counts();
drop function if exists public.available_approval_inventory(uuid[]);

with retired as (
 update public.orders set order_status='cancelled',fulfilment_status='cancelled',updated_at=now()
 where order_status in('pending_approval','under_review') returning order_id
)
update public.inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now()
where stock_status='reserved' and reserved_order_id in(select order_id from retired);

create function public.place_payment_order(
 p_ids uuid[],p_customer jsonb,p_user uuid,p_token text,p_provider text,p_expected numeric
) returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare prior orders%rowtype; prior_ids uuid[];
begin
 if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then
  raise exception 'Verified customer account required';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_token,0));
 select * into prior from orders where tracking_token_hash=p_token and user_id=p_user;
 if found then
  select array_agg(inventory_id order by inventory_id) into prior_ids from order_items where order_id=prior.order_id;
  if prior_ids is distinct from array(select id from unnest(p_ids) id order by id)
   or prior.total_amount is distinct from p_expected or prior.payment_provider is distinct from p_provider
   or prior.customer_name is distinct from p_customer->>'name' or prior.customer_phone is distinct from p_customer->>'phone'
   or prior.delivery_method is distinct from p_customer->>'method' or prior.delivery_address is distinct from p_customer->'address'
   or prior.order_notes is distinct from p_customer->>'notes' then
   raise exception 'A payment order already exists. Open My Orders to continue.';
  end if;
  if not exists(select 1 from payable_order(prior.order_reference,p_user,p_provider)) then
   raise exception 'This order is no longer eligible for payment.';
  end if;
  return jsonb_build_object('reference',prior.order_reference,'total',prior.total_amount,'created_at',prior.created_at,
   'subtotal',prior.subtotal,'fee',prior.delivery_fee,'discount',prior.discount_amount,'fee_pending',prior.delivery_fee_pending);
 end if;
 return start_stock_checkout(p_ids,p_customer,p_user,p_token,true,p_provider,p_expected,'website');
end $$;
revoke execute on function public.place_payment_order(uuid[],jsonb,uuid,text,text,numeric) from public,anon,authenticated;
grant execute on function public.place_payment_order(uuid[],jsonb,uuid,text,text,numeric) to service_role;

create or replace function public.merge_customer_lists(p_user uuid,p_cart uuid[],p_wishlist text[])
returns jsonb language plpgsql set search_path=public,pg_temp as $$
begin
 insert into cart_items(user_id,variant_id,inventory_id,quantity)
 select p_user,i.variant_id,i.inventory_id,1 from inventory i
 join public_catalogue d on d.id=i.inventory_id::text and d.available
 where i.inventory_id=any(p_cart)
 on conflict(user_id,inventory_id) do nothing;
 insert into wishlist(user_id,product_id)
 select p_user,p.product_id from products p where p.slug=any(p_wishlist) and p.is_active
 on conflict(user_id,product_id) do nothing;
 return jsonb_build_object(
  'cart',coalesce((select jsonb_agg(inventory_id) from cart_items where user_id=p_user),'[]'),
  'saved',coalesce((select jsonb_agg(p.slug) from wishlist w join products p using(product_id) where w.user_id=p_user and p.is_active),'[]')
 );
end $$;

create or replace function public.update_fulfilment(p_order uuid,p_state text,p_tracking text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare target orders%rowtype;
begin
 select * into target from orders where order_id=p_order for update;
 if not found or target.order_status<>'payment_confirmed' or target.payment_provider not in('payfast','payfast_sandbox') or not (
   p_state=target.fulfilment_status
   or (target.fulfilment_status='pending' and p_state='processing')
   or (target.fulfilment_status='processing' and p_state='packed')
   or (target.delivery_method='collection' and (
    (target.fulfilment_status in('processing','packed') and p_state='ready_for_collection')
    or (target.fulfilment_status='ready_for_collection' and p_state='collected')
   ))
   or (target.delivery_method='delivery' and (
    (target.fulfilment_status in('processing','packed') and p_state='shipped')
    or (target.fulfilment_status='shipped' and p_state in('out_for_delivery','delivered'))
    or (target.fulfilment_status='out_for_delivery' and p_state='delivered')
   ))
 ) then raise exception 'Invalid fulfilment transition'; end if;
 update orders set fulfilment_status=p_state,tracking_number=nullif(p_tracking,''),updated_at=now() where order_id=p_order;
 if target.fulfilment_status<>p_state then
  insert into notifications(user_id,title,message) values(target.user_id,replace(p_state,'_',' '),target.order_reference);
 end if;
end $$;

notify pgrst,'reload schema';
commit;
