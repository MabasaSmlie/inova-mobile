begin;

create table public.support_requests(
 request_id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 order_id uuid references public.orders(order_id) on delete set null,
 subject text not null check(char_length(subject) between 1 and 100),
 message text not null check(char_length(message) between 1 and 2000),
 status text not null default 'open' check(status in('open','resolved')),
 response text check(char_length(response) between 1 and 2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index support_requests_customer_idx on public.support_requests(user_id,created_at desc);
create index support_requests_inbox_idx on public.support_requests(status,created_at desc);
alter table public.support_requests enable row level security;
revoke all on public.support_requests from anon,authenticated;
grant select,insert,update on public.support_requests to service_role;

create function public.resolve_support_request(p_request uuid,p_admin uuid,p_response text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare customer uuid;
begin
 if not exists(select 1 from profiles where user_id=p_admin and role='admin') then
  raise exception 'Administrator access required';
 end if;
 update support_requests
 set response=trim(p_response),status='resolved',updated_at=now()
 where request_id=p_request and status='open' returning user_id into customer;
 if not found then raise exception 'Support request is no longer open'; end if;
 insert into notifications(user_id,title,message) values(customer,'Support reply','Read the reply in your Help Centre.');
 insert into audit_logs(admin_id,entity_type,entity_id,action)
 values(p_admin,'support_request',p_request::text,'resolve');
end $$;
revoke execute on function public.resolve_support_request(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.resolve_support_request(uuid,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
