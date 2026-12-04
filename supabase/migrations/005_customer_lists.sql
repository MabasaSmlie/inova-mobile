begin;
create function merge_customer_lists(p_user uuid,p_cart uuid[],p_wishlist text[])
returns jsonb language plpgsql set search_path=public as $$
begin
 insert into cart_items(user_id,variant_id,inventory_id,quantity)
 select p_user,i.variant_id,i.inventory_id,1 from inventory i
 where inventory_id=any(p_cart) and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now()))
 on conflict(user_id,inventory_id) do nothing;
 insert into wishlist(user_id,product_id)
 select p_user,p.product_id from products p where p.slug=any(p_wishlist) and p.is_active
 on conflict(user_id,product_id) do nothing;
 return jsonb_build_object(
 'cart',coalesce((select jsonb_agg(c.inventory_id) from cart_items c join public_catalogue d on d.id=c.inventory_id::text where c.user_id=p_user and d.available),'[]'),
 'saved',coalesce((select jsonb_agg(p.slug) from wishlist w join products p using(product_id) where w.user_id=p_user and p.is_active),'[]')
 );
end $$;
create function change_customer_list(p_user uuid,p_list text,p_key text,p_add boolean)
returns void language plpgsql set search_path=public as $$
begin
 if p_list='cart' then
  if p_add then
   insert into cart_items(user_id,variant_id,inventory_id,quantity)
   select p_user,i.variant_id,i.inventory_id,1 from inventory i join public_catalogue d on d.id=i.inventory_id::text
   where i.inventory_id=p_key::uuid and d.available
   on conflict(user_id,inventory_id) do nothing;
   if not found and not exists(select 1 from cart_items where user_id=p_user and inventory_id=p_key::uuid) then raise exception 'Device unavailable'; end if;
  else
   delete from cart_items where user_id=p_user and inventory_id=p_key::uuid;
  end if;
 elsif p_list='wishlist' then
  if p_add then
   insert into wishlist(user_id,product_id) select p_user,product_id from products where slug=p_key and is_active
   on conflict(user_id,product_id) do nothing;
  else
   delete from wishlist w using products p where w.product_id=p.product_id and p.slug=p_key and w.user_id=p_user;
  end if;
 else
  raise exception 'Unknown list';
 end if;
end $$;
revoke execute on function merge_customer_lists(uuid,uuid[],text[]),change_customer_list(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function merge_customer_lists(uuid,uuid[],text[]),change_customer_list(uuid,text,text,boolean) to service_role;
commit;