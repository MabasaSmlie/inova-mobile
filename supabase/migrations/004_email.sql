begin;
create table email_outbox(
 event_id uuid primary key default gen_random_uuid(),
 order_id uuid not null references orders,
 event_type text not null,
 recipient text,
 subject text not null,
 body text not null,
 created_at timestamptz not null default now(),
 next_attempt timestamptz not null default now(),
 attempts integer not null default 0,
 sent_at timestamptz,
 provider_id text,
 unique(order_id,event_type)
);
alter table email_outbox enable row level security;
revoke all on email_outbox from anon,authenticated;
grant all on email_outbox to service_role;
create index email_outbox_pending on email_outbox(next_attempt) where sent_at is null;

create function enqueue_order_email() returns trigger language plpgsql set search_path=public as $$
declare event text; heading text; message text;
begin
 if new.payment_provider<>'payfast' then return new; end if;
 if tg_op='INSERT' then
  insert into email_outbox(order_id,event_type,subject,body)
  values(new.order_id,'admin_created','New iNova Mobile order',new.order_reference||' is awaiting payment.');
  return new;
 end if;
 if new.order_status<>old.order_status then
  event:='payment_'||new.order_status;
  if new.order_status='payment_confirmed' then
   heading:='Payment receipt for '||new.order_reference;
   message:='iNova Mobile confirmed your Payfast payment for order '||new.order_reference||'. Amount paid: ZAR '||new.total_amount||'.';
  elsif new.order_status in('payment_failed','cancelled','refunded','payment_review') then
   heading:='Payment update for '||new.order_reference;
   message:='Order '||new.order_reference||' payment status: '||replace(new.order_status,'_',' ')||'.';
  end if;
 elsif new.fulfilment_status<>old.fulfilment_status then
  event:='fulfilment_'||new.fulfilment_status;
  heading:='Order update for '||new.order_reference;
  message:='Order '||new.order_reference||' fulfilment status: '||replace(new.fulfilment_status,'_',' ')||'.';
  if nullif(new.tracking_number,'') is not null then message:=message||' Courier tracking: '||new.tracking_number||'.'; end if;
 end if;
 if heading is not null then
  insert into email_outbox(order_id,event_type,recipient,subject,body)
  values(new.order_id,event,new.customer_email,heading,message||' Use the private tracking key from checkout for updates.')
  on conflict(order_id,event_type) do nothing;
  if new.order_status<>old.order_status then
   insert into email_outbox(order_id,event_type,subject,body)
   values(new.order_id,'admin_'||event,heading,message) on conflict(order_id,event_type) do nothing;
  end if;
 end if;
 return new;
end $$;
create trigger queue_order_email after insert or update of order_status,fulfilment_status on orders
 for each row execute function enqueue_order_email();

create function claim_order_emails(p_admin_enabled boolean)
returns setof email_outbox language sql set search_path=public as $$
 update email_outbox set attempts=attempts+1,next_attempt=now()+interval '5 minutes'
 where event_id in (
  select event_id from email_outbox
  where sent_at is null and attempts<10 and next_attempt<=now() and created_at>now()-interval '23 hours'
   and (recipient is not null or p_admin_enabled)
  order by created_at,event_id limit 5 for update skip locked
 )
 returning *;
$$;
revoke execute on function enqueue_order_email(),claim_order_emails(boolean) from public,anon,authenticated;
grant execute on function enqueue_order_email(),claim_order_emails(boolean) to service_role;
commit;