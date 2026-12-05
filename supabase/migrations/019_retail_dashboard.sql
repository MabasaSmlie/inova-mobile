begin;

create function public.retail_sales_summary() returns jsonb
language sql stable set search_path=public,pg_temp as $$
 select jsonb_set(summary,'{counts}',summary->'counts'||jsonb_build_object(
  'orders_today',(select count(*) from orders
   where created_at>=date_trunc('day',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg'),
  'paid_orders',(select count(*) from orders where order_status='payment_confirmed'),
  'processing_orders',(select count(*) from orders where fulfilment_status in('processing','packed','shipped','out_for_delivery','ready_for_collection')),
  'cancelled_orders',(select count(*) from orders where order_status='cancelled'),
  'available_products',(select count(distinct slug) from public_catalogue where available),
  'low_stock_variants',(select count(*) from (
   select v.variant_id from product_variants v
   join products p using (product_id)
   left join accessory_stock_settings s using (variant_id)
   join inventory i using (variant_id)
   where p.is_active and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now()))
   group by v.variant_id,s.low_stock_threshold
   having count(*)<=coalesce(s.low_stock_threshold,1)
  ) low)
 )) from (select sales_summary() as summary) data;
$$;
revoke execute on function public.retail_sales_summary() from public,anon,authenticated;
grant execute on function public.retail_sales_summary() to service_role;

commit;
