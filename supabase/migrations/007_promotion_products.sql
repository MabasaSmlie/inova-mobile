begin;

create function set_promotion_products(p_promotion uuid,p_products uuid[])
returns void language plpgsql set search_path=public as $$
begin
 perform 1 from promotions where promotion_id=p_promotion for update;
 if not found then raise exception 'Promotion not found'; end if;
 delete from promotion_products where promotion_id=p_promotion;
 insert into promotion_products(promotion_id,product_id)
 select distinct p_promotion,product_id from unnest(p_products) as product_id;
end $$;

revoke execute on function set_promotion_products(uuid,uuid[]) from public,anon,authenticated;
grant execute on function set_promotion_products(uuid,uuid[]) to service_role;

commit;
