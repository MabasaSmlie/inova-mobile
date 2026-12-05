begin;

create function public.notify_new_website_order()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 insert into public.notifications(title,message)
 values('New iNova Mobile order',new.order_reference);
 return new;
end $$;

create trigger notify_new_website_order after insert on public.orders
for each row when (new.order_source='website' and new.order_status='pending_payment')
execute function public.notify_new_website_order();
revoke execute on function public.notify_new_website_order() from public,anon,authenticated;

create function public.notify_verified_customer()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.notifications(user_id,title,message)
 select user_id,'Welcome to iNova Mobile','Your email is verified. You can now check out and track your orders.'
 from public.profiles where user_id=new.id and role='customer';
 return new;
end $$;

create trigger notify_verified_customer after update of email_confirmed_at on auth.users
for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function public.notify_verified_customer();
create trigger notify_verified_customer_on_insert after insert on auth.users
for each row when (new.email_confirmed_at is not null)
execute function public.notify_verified_customer();
revoke execute on function public.notify_verified_customer() from public,anon,authenticated;

create function public.cancel_unpaid_order_as_admin(p_order uuid,p_admin uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
declare target public.orders%rowtype;
begin
 if not exists(select 1 from public.profiles where user_id=p_admin and role='admin') then
  raise exception 'Administrator access required';
 end if;
 select * into target from public.orders where order_id=p_order for update;
 if not found or target.order_status<>'pending_payment'
  or target.approval_status not in('automatic','approved')
  or target.payment_deadline<=clock_timestamp() then
  raise exception 'Order is no longer awaiting payment';
 end if;
 perform set_config('inova.order_admin',p_admin::text,true);
 update public.orders set order_status='cancelled',fulfilment_status='cancelled',updated_at=now()
 where order_id=p_order;
 update public.inventory set stock_status='available',reserved_order_id=null,reserved_until=null,updated_at=now()
 where reserved_order_id=p_order and stock_status='reserved';
end $$;
revoke execute on function public.cancel_unpaid_order_as_admin(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cancel_unpaid_order_as_admin(uuid,uuid) to service_role;

commit;
