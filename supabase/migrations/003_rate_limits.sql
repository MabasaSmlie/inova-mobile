begin;
create table api_request_limits(
 scope text not null,
 bucket text not null,
 window_start timestamptz not null,
 requests integer not null default 1,
 primary key(scope,bucket,window_start)
);
alter table api_request_limits enable row level security;
revoke all on api_request_limits from anon,authenticated;
grant all on api_request_limits to service_role;

create function take_request(p_scope text,p_bucket text,p_limit integer)
returns boolean language plpgsql set search_path=public as $$
declare current_window timestamptz:=date_trunc('minute',now()); count_in_window integer;
begin
 insert into api_request_limits(scope,bucket,window_start) values(p_scope,p_bucket,current_window)
 on conflict(scope,bucket,window_start) do update set requests=api_request_limits.requests+1
 returning requests into count_in_window;
 return count_in_window<=p_limit;
end $$;
revoke execute on function take_request(text,text,integer) from public,anon,authenticated;
grant execute on function take_request(text,text,integer) to service_role;
commit;