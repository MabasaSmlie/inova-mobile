begin;
alter table addresses
 add column recipient_name text,
 add column recipient_phone text,
 add column unit text,
 add column delivery_instructions text;
create unique index one_default_address_per_customer on addresses(user_id) where is_default;
create function set_default_address(p_user uuid,p_address uuid) returns boolean
language plpgsql set search_path=public as $$
begin
 perform 1 from profiles where user_id=p_user for update;
 if not exists(select 1 from addresses where address_id=p_address and user_id=p_user for update) then return false; end if;
 update addresses set is_default=false where user_id=p_user and is_default and address_id<>p_address;
 update addresses set is_default=true where address_id=p_address and user_id=p_user;
 return true;
end $$;
revoke execute on function set_default_address(uuid,uuid) from public,anon,authenticated;
grant execute on function set_default_address(uuid,uuid) to service_role;
commit;
