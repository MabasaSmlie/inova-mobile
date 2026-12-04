begin;
alter table orders drop constraint orders_fulfilment_status_check;
alter table orders add constraint orders_fulfilment_status_check
 check(fulfilment_status in('pending','processing','packed','ready_for_collection','shipped','out_for_delivery','delivered','collected','cancelled'));

create table order_status_history(
 history_id bigint generated always as identity primary key,
 order_id uuid not null references orders on delete cascade,
 status text not null,
 occurred_at timestamptz not null default now()
);
create index order_history_order_idx on order_status_history(order_id,history_id);
alter table order_status_history enable row level security;
revoke all on order_status_history from anon,authenticated;
grant select on order_status_history to service_role;

insert into order_status_history(order_id,status,occurred_at) select order_id,'placed',created_at from orders;

create function capture_order_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.order_status_history(order_id,status,occurred_at) values(new.order_id,'placed',new.created_at),(new.order_id,new.order_status,new.created_at);
 else
  if old.order_status is distinct from new.order_status then
   insert into public.order_status_history(order_id,status) values(new.order_id,new.order_status);
  end if;
  if old.fulfilment_status is distinct from new.fulfilment_status and new.fulfilment_status<>new.order_status then
   insert into public.order_status_history(order_id,status) values(new.order_id,new.fulfilment_status);
  end if;
 end if;
 return new;
end $$;
create trigger order_history after insert or update of order_status,fulfilment_status on orders
 for each row execute function capture_order_status();

create or replace function update_fulfilment(p_order uuid,p_state text,p_tracking text) returns void language plpgsql set search_path=public as $$
declare target orders%rowtype;
begin
 select * into target from orders where order_id=p_order for update;
 if not found or target.order_status<>'payment_confirmed' or target.payment_provider<>'payfast' or not (
  p_state=target.fulfilment_status or
  (target.fulfilment_status='pending' and p_state='processing') or
  (target.delivery_method='collection' and (
   (target.fulfilment_status='processing' and p_state='ready_for_collection') or
   (target.fulfilment_status='ready_for_collection' and p_state='collected')
  )) or
  (target.delivery_method='delivery' and (
   (target.fulfilment_status='processing' and p_state in('packed','shipped')) or
   (target.fulfilment_status='packed' and p_state='shipped') or
   (target.fulfilment_status='shipped' and p_state in('out_for_delivery','delivered')) or
   (target.fulfilment_status='out_for_delivery' and p_state='delivered')
  ))
 ) then raise exception 'Invalid fulfilment transition'; end if;
 update orders set fulfilment_status=p_state,tracking_number=nullif(p_tracking,''),updated_at=now() where order_id=p_order;
 insert into notifications(user_id,title,message) values(target.user_id,replace(p_state,'_',' '),target.order_reference);
end $$;
commit;
