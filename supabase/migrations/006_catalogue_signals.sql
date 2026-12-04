create or replace view public_catalogue with(security_invoker=true) as
select coalesce(i.inventory_id,v.variant_id)::text id,p.slug,p.model_name model,p.description,p.screen_size screen,p.processor chip,p.camera,p.release_year as "year",p.is_featured featured,
 v.storage_capacity storage,v.colour,v.condition,coalesce(i.selling_price_override,v.discount_price,v.price) price,
 case when coalesce(i.selling_price_override,v.discount_price,v.price)<v.price then v.price end original,
 v.warranty_months warranty,i.battery_health battery,i.condition_grade grade,
 i.inventory_id is not null available,
 (select im.image_url from product_images im where im.product_id=p.product_id and (im.inventory_id is null or im.inventory_id=i.inventory_id)
  and (im.variant_id is null or im.variant_id=v.variant_id) order by (im.inventory_id is not null) desc,(im.variant_id is not null) desc,im.display_order limit 1) image,
 array(select im.image_url from product_images im where im.product_id=p.product_id and (im.inventory_id is null or im.inventory_id=i.inventory_id)
   and (im.variant_id is null or im.variant_id=v.variant_id) order by im.display_order,im.image_id) images,
 coalesce((select jsonb_agg(jsonb_build_object('rating',r.rating,'comment',r.comment) order by r.created_at desc)
   from (select rating,comment,created_at from reviews where product_id=p.product_id and moderation_status='approved' order by created_at desc limit 20) r),'[]') reviews,
 p.is_new_arrival new_arrival,p.created_at listed_at,coalesce(sales.verified_sales,0) verified_sales
from products p join product_variants v using(product_id)
left join inventory i on i.variant_id=v.variant_id and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now()))
left join (
 select oi.product_id,sum(oi.quantity) verified_sales
 from order_items oi join orders o using(order_id)
 where o.order_status='payment_confirmed' and o.payment_provider='payfast'
 group by oi.product_id
) sales on sales.product_id=p.product_id
where p.is_active;
