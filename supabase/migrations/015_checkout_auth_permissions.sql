begin;

-- Keep auth.users private while allowing the checkout routine to verify account status.
revoke execute on function public.start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text)
 from public,anon,authenticated;
alter function public.start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text)
 set search_path=public,pg_temp;
alter function public.start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text)
 security definer;
grant execute on function public.start_stock_checkout(uuid[],jsonb,uuid,text,boolean,text,numeric,text)
 to service_role;

notify pgrst,'reload schema';
commit;
