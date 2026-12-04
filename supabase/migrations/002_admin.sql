begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('product-images','product-images',true,4500000,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;

create function sales_summary() returns jsonb language sql stable set search_path=public as $$
 select jsonb_build_object('counts',jsonb_build_object(
 'verified_revenue',coalesce((select sum(amount) from payments where payment_provider='payfast' and payment_status in('confirmed','refunded')),0)-coalesce((select sum(r.amount) from refunds r join payments p using(payment_id) where p.payment_provider='payfast'),0),
 'total_orders',(select count(*) from orders),
 'total_sales',(select count(*) from payments where payment_provider='payfast' and payment_status in('confirmed','refunded')),
 'low_stock_variants',(select count(*) from (select i.variant_id from inventory i join product_variants v using(variant_id) join products p using(product_id) where p.is_active and (i.stock_status='available' or (i.stock_status='reserved' and i.reserved_until<=now())) group by i.variant_id having count(*)=1) low),
 'sold_out_variants',(select count(*) from public_catalogue where not available),
 'pending_orders',(select count(*) from orders where order_status='pending_payment'),
 'completed_orders',(select count(*) from orders where fulfilment_status in('delivered','collected')),
 'total_customers',(select count(*) from profiles where role='customer'),
 'available_devices',(select count(*) from inventory where stock_status='available' or (stock_status='reserved' and reserved_until<=now())),
 'successful_payments',(select count(*) from payments where payment_provider='payfast' and payment_status='confirmed'),
 'failed_payments',(select count(*) from payments where payment_provider='payfast' and payment_status='failed'),
 'refunded_payments',(select count(distinct r.payment_id) from refunds r join payments p using(payment_id) where p.payment_provider='payfast')
 ),'daily',coalesce((select jsonb_agg(jsonb_build_object('day',report_day,'revenue',revenue) order by report_day) from (
 select report_day,sum(amount) revenue from (
 select (paid_at at time zone 'Africa/Johannesburg')::date as report_day,amount from payments where payment_provider='payfast' and payment_status in('confirmed','refunded')
 union all select (r.created_at at time zone 'Africa/Johannesburg')::date,-r.amount from refunds r join payments p using(payment_id) where p.payment_provider='payfast'
 ) totals group by report_day
 ) daily),'[]'::jsonb),
 'best_sellers',coalesce((select jsonb_agg(jsonb_build_object('name',model,'value',n) order by n desc,model) from (
 select oi.product_name_snapshot model,count(*) n from order_items oi join orders o using(order_id)
 where o.order_status='payment_confirmed' and o.payment_provider='payfast'
 group by oi.product_name_snapshot order by n desc limit 10
 ) ranked),'[]'::jsonb),
 'order_statuses',coalesce((select jsonb_agg(jsonb_build_object('name',status,'value',n) order by status) from (
 select replace(order_status,'_',' ') status,count(*) n from orders where payment_provider='payfast' group by order_status
 ) statuses),'[]'::jsonb));
$$;
create function update_fulfilment(p_order uuid,p_state text,p_tracking text) returns void language plpgsql set search_path=public as $$
declare target orders%rowtype;
begin
 select * into target from orders where order_id=p_order for update;
 if not found or target.order_status<>'payment_confirmed' or target.payment_provider<>'payfast' or not (
 p_state=target.fulfilment_status or
 (target.fulfilment_status='pending' and p_state='processing') or
 (target.fulfilment_status='processing' and ((target.delivery_method='collection' and p_state='ready_for_collection') or (target.delivery_method='delivery' and p_state='shipped'))) or
 (target.fulfilment_status='shipped' and p_state='delivered') or
 (target.fulfilment_status='ready_for_collection' and p_state='collected')
 ) then raise exception 'Invalid fulfilment transition'; end if;
 update orders set fulfilment_status=p_state,tracking_number=nullif(p_tracking,''),updated_at=now() where order_id=p_order;
 insert into notifications(user_id,title,message) values(target.user_id,replace(p_state,'_',' '),target.order_reference);
end $$;

create function update_return(p_return uuid,p_state text) returns void language plpgsql set search_path=public as $$
declare target returns%rowtype;
begin
 select * into target from returns where return_id=p_return for update;
 if not found or not (
 (target.return_status='requested' and p_state in('approved','rejected')) or
 (target.return_status='approved' and p_state='received') or
 (target.return_status='received' and p_state='closed')
 ) then raise exception 'Invalid return transition'; end if;
 update returns set return_status=p_state where return_id=p_return;
 insert into notifications(user_id,title,message)
 select user_id,'Return '||p_state,order_reference from orders where order_id=target.order_id;
end $$;

create function record_refund(p_return uuid,p_reference text,p_amount numeric) returns void language plpgsql set search_path=public as $$
declare target returns%rowtype; payment payments%rowtype; refunded numeric; item_price numeric;
begin
 select * into target from returns where return_id=p_return for update;
 if not found or target.return_status not in('received','closed') or target.refund_amount is not null or p_amount<=0 then raise exception 'Invalid refund'; end if;
 select * into payment from payments where order_id=target.order_id and payment_status='confirmed' for update;
 if not found then raise exception 'No verified payment'; end if;
 select unit_price into item_price from order_items where item_id=target.order_item_id;
 select coalesce(sum(amount),0) into refunded from refunds where payment_id=payment.payment_id;
 if p_amount>item_price or p_amount+refunded>payment.amount then raise exception 'Refund exceeds payment or item'; end if;
 insert into refunds(payment_id,return_id,provider_reference,amount) values(payment.payment_id,p_return,p_reference,p_amount);
 update returns set refund_amount=p_amount,return_status='closed' where return_id=p_return;
 if p_amount+refunded=payment.amount then
 update orders set order_status='refunded',updated_at=now() where order_id=target.order_id;
 update payments set payment_status='refunded' where payment_id=payment.payment_id;
 end if;
 insert into notifications(user_id,title,message)
 select user_id,'Refund recorded',order_reference from orders where order_id=target.order_id;
end $$;

revoke execute on function sales_summary(), update_fulfilment(uuid,text,text), update_return(uuid,text), record_refund(uuid,text,numeric) from public,anon,authenticated;
grant execute on function sales_summary(), update_fulfilment(uuid,text,text), update_return(uuid,text), record_refund(uuid,text,numeric) to service_role;
commit;