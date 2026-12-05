import Link from 'next/link';
import Image from 'next/image';
import {notFound} from 'next/navigation';
import {adminUser,database} from '@/lib/server';
import {paymentConfig} from '@/lib/payment';
import {AdminLogin} from '@/components/workflows';
import {AdminPanel,type AdminRow,type ProductImage} from '@/components/admin';
import {AdminPreview} from '@/components/admin-preview';
import {demoMode,money} from '@/lib/catalog';
export const dynamic='force-dynamic';
export const metadata={title:'Administration',robots:{index:false,follow:false}};
const sections=[['products','Products'],['categories','Categories'],['inventory','Inventory'],['accessory-stock','Accessory and combo stock'],['orders','Orders'],['payments','Payments'],['promotions','Promotions'],['reviews','Reviews'],['returns','Returns & refunds'],['reports','Sales reports'],['customers','Customers'],['support','Customer support'],['notifications','Notifications'],['settings','Website settings'],['audit_logs','Audit logs']] as const;
const selections:Record<string,string>={
 products:'product_id,model_name,slug,description,screen_size,processor,camera,release_year,is_featured,is_new_arrival,is_active',
 categories:'category_id,category_name,slug,description,is_active',
 'accessory-stock':'variant_id,sku,available_quantity,reserved_quantity,sold_quantity,low_stock_threshold',
 inventory:'inventory_id,variant_id,sku,stock_status,battery_health,condition_grade,selling_price_override,reserved_until',
 orders:'order_id,order_reference,order_source,payment_provider,order_status,payment_status,fulfilment_status,total_amount,delivery_method,tracking_number,created_at',
 promotions:'promotion_id,promotion_name,discount_code,discount_type,discount_value,usage_limit,is_active,is_daily_deal,end_date',
 reviews:'review_id,rating,comment,moderation_status',returns:'return_id,reason,return_status,created_at',
 support:'request_id,user_id,order_id,subject,message,status,response,created_at',
 customers:'user_id,email,full_name,phone_number,created_at',notifications:'notification_id,title,message,created_at',
 audit_logs:'action,entity_type,entity_id,created_at'
};
type Props={params:Promise<{section?:string[]}>;searchParams:Promise<{page?:string|string[]}>};
const paymentPageSize=50;
type OrderItem={item_id:string;product_name_snapshot:string;inventory_id:string;variant_id:string;quantity:number;unit_price:number;
 products:{product_images:{image_url:string;inventory_id:string|null;variant_id:string|null;display_order:number}[]}|null};
type PaymentOrder={order_reference:string;customer_name:string;customer_email:string};
export default async function Admin({params,searchParams}:Props){
 const path=(await params).section??[];
 if(path[0]==='preview'){
  if(!demoMode||path.length!==1)notFound();
  return <AdminPreview/>;
 }
 const user=await adminUser(false);
 const db=database();
 if(!user||!db)return <main className="wrap section narrow"><h1>Administration</h1><p>Sign in with an authorised administrator account.</p>{demoMode?<><p className="notice">Connect Supabase and create your administrator account to enable sign-in.</p><Link className="button primary" href="/admin/preview">Open admin preview</Link></>:<AdminLogin/>}<p><Link href="/">Back to store</Link></p></main>;
 const active=path[0]??'dashboard';
 if(path.length>1||(active!=='dashboard'&&!sections.some(([name])=>name===active)))notFound();
 let rows:AdminRow[]=[];
 let productImages:ProductImage[]=[];
 let variants:AdminRow[]=[];
 let categories:AdminRow[]=[];
 let settings:Record<string,unknown>={};
 let loadError=false;
 let paymentPage=1;
 let hasMorePayments=false;
 let orderItems:Record<string,OrderItem[]>={};
 let orderPage=1;
 let hasMoreOrders=false;
 const readiness=active==='dashboard'?await Promise.all([
  db.from('orders').select('order_id,payment_deadline').limit(1),
  db.from('categories').select('category_id').limit(1),
  db.from('public_catalogue').select('id',{count:'exact',head:true}).eq('available',true),
  db.from('settings').select('value').eq('key','store').maybeSingle()
 ]):null;
 if(readiness&&!readiness[0].error)await db.rpc('maintain_order_deadlines');
 const storeSettings=readiness?.[3].data?.value;
 const checkoutChecks=readiness?[
  {label:'Database migrations',ready:!readiness[0].error&&!readiness[1].error},
  {label:'Published stock',ready:(readiness[2].count??0)>0,href:'/admin/inventory'},
  {label:'Delivery or collection',ready:storeSettings?.delivery_fee!=null||Boolean(storeSettings?.collection_address?.trim()),href:'/admin/settings'},
  {label:'Payfast on public HTTPS',ready:Boolean(paymentConfig())}
 ]:[];
 if(active==='payments'){
  const {page}=await searchParams;
  if(typeof page==='string'&&/^\d{1,7}$/.test(page))paymentPage=Math.max(1,Number(page));
  const offset=(paymentPage-1)*paymentPageSize;
  const result=await db.from('payments')
   .select('payment_id,payment_provider,transaction_reference,payment_status,reconciled_at,reconciliation_reference,amount,paid_at,created_at,orders(order_reference,customer_name,customer_email)')
   .order('created_at',{ascending:false}).order('payment_id',{ascending:false}).range(offset,offset+paymentPageSize)
   .overrideTypes<{orders:PaymentOrder|null}[]>();
  loadError=!!result.error;
  hasMorePayments=(result.data?.length??0)>paymentPageSize;
  rows=(result.data??[]).slice(0,paymentPageSize).map(({orders,amount,paid_at,created_at,...payment})=>({
   order_reference:orders?.order_reference??null,
   customer:orders?.customer_name??null,
   email:orders?.customer_email??null,
   ...payment,
   amount:money(Number(amount)),
   recorded_at:new Date(paid_at??created_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})
  }));
 }
 if(selections[active]){
  const table=active==='customers'?'profiles':active==='accessory-stock'?'accessory_inventory':active==='support'?'support_requests':active;
  const query=db.from(table).select(selections[active]).limit(100);
  if(active==='orders'){
   const {page}=await searchParams;
   if(typeof page==='string'&&/^\d{1,7}$/.test(page))orderPage=Math.max(1,Number(page));
  }
  const offset=(orderPage-1)*paymentPageSize;
  const result=await (active==='orders'?db.from('orders').select(selections.orders).order('created_at',{ascending:false}).order('order_id',{ascending:false}).range(offset,offset+paymentPageSize):
   active==='support'?query.order('status').order('created_at',{ascending:false}):active==='notifications'?query.is('user_id',null).order('created_at',{ascending:false}):query);
  rows=(result.data??[]) as unknown as AdminRow[];loadError=!!result.error;
  if(active==='orders'){
   hasMoreOrders=rows.length>paymentPageSize;
   rows=rows.slice(0,paymentPageSize);
  }
 }
 if(active==='orders'&&rows.length){
  const details=await db.from('orders').select('order_id,customer_name,customer_email,customer_phone,delivery_address,items:order_items(item_id,product_name_snapshot,inventory_id,variant_id,quantity,unit_price,products(product_images(image_url,inventory_id,variant_id,display_order))),transactions:payments(payment_method,transaction_reference,payment_status,amount,created_at)')
   .in('order_id',rows.map(row=>row.order_id)).overrideTypes<{items:OrderItem[]}[]>();
  loadError ||= !!details.error;
  orderItems=Object.fromEntries((details.data??[]).map(order=>[order.order_id,order.items]));
  if(details.data)rows=rows.map(row=>{
   const detail=details.data.find(order=>order.order_id===row.order_id);
   if(!detail)return row;
   const address=detail.delivery_address;
   const transactions=[...detail.transactions].sort((a,b)=>b.created_at.localeCompare(a.created_at));
   const settled=transactions.find(transaction=>['confirmed','refunded'].includes(transaction.payment_status));
   const payment=settled??transactions[0];
   return {...row,customer:detail.customer_name,email:detail.customer_email,phone:detail.customer_phone,
    address:address?[address.unit,address.street,address.suburb,address.city,address.province,address.postal,address.delivery_instructions].filter(Boolean).join(', '):null,
    items:detail.items.map(item=>item.quantity+' × '+item.product_name_snapshot).join(', '),
    payment_method:payment?.payment_method??null,paid_amount:settled?money(Number(settled.amount)):null,
    payment_status:row.payment_status==='paid'?'Paid':row.payment_status==='unpaid'?'Awaiting payment':row.payment_status,
    last_payment_attempt:payment?.payment_status??null,transaction_reference:payment?.transaction_reference??null};
  });
 }
 if(active==='promotions'&&rows.length){
  const result=await db.from('promotion_products').select('promotion_id,product_id').in('promotion_id',rows.map(row=>row.promotion_id));
  loadError ||= !!result.error;
  if(result.data)rows=rows.map(row=>({...row,product_ids:result.data.filter(item=>item.promotion_id===row.promotion_id).map(item=>item.product_id).join(', ')}));
 }
 if(active==='products'||active==='inventory'){
  const result=await db.from('product_variants').select('variant_id,product_id,sku,storage_capacity,colour,condition,price,discount_price,warranty_months').limit(250);
  variants=result.data??[];loadError ||= !!result.error;
 }
 if(active==='settings'){
  const result=await db.from('settings').select('value').eq('key','store').single();
  settings=result.data?.value??{};loadError=!!result.error;
 }
 if(active==='products'){
  const result=await db.from('categories').select('category_id,category_name,slug,is_active').order('category_name');
  categories=result.data??[];
  if(!result.error){
   const [details,variantDetails]=await Promise.all([
    db.from('products').select('product_id,product_type,category_id,specifications').in('product_id',rows.map(row=>row.product_id)),
    db.from('product_variants').select('variant_id,watch_case_size,connectivity,material').in('variant_id',variants.map(row=>row.variant_id))
   ]);
   if(details.data)rows=rows.map(row=>{
    const detail=details.data.find(item=>item.product_id===row.product_id);
    if(!detail)return row;
    return {...row,...detail,specifications:Object.entries(detail.specifications??{}).map(([name,value])=>name+': '+String(value)).join('\n')};
   });
   if(variantDetails.data)variants=variants.map(row=>({...row,...variantDetails.data.find(item=>item.variant_id===row.variant_id)}));
  }
 }
 if(active==='products'&&rows.length){
  const pictures=await db.from('product_images').select('image_id,product_id,image_url,alt_text').in('product_id',rows.map(row=>row.product_id))
   .order('display_order').order('image_id');
  productImages=pictures.data??[];
  loadError ||= !!pictures.error;
 }
 const summary=(active==='dashboard'||active==='reports')?await db.rpc('retail_sales_summary'):null;
 loadError ||= !!summary?.error;
 const alerts=active==='dashboard'?await db.from('notifications').select('notification_id,title,message')
  .is('user_id',null).order('created_at',{ascending:false}).limit(5):null;
 loadError ||= !!alerts?.error;
 return <main className="wrap section"><Link className="text-link" href="/">Back to iNova Mobile</Link><h1>Administration</h1><div className="admin-shell"><nav className="admin-nav" aria-label="Administration"><Link className="button outline" href="/admin">Dashboard</Link>{sections.map(([key,label])=><Link aria-current={active===key?'page':undefined} className={'button '+(key===active?'primary':'outline')} key={key} href={'/admin/'+key}>{label}</Link>)}</nav>
 <div className="admin-content"><h2>{sections.find(([key])=>key===active)?.[1]??'Dashboard'}</h2>
 {loadError&&<p className="notice" role="alert">Some data could not be loaded.</p>}
 {checkoutChecks.length>0&&<section className="panel">
  <h3>Checkout setup</h3>
  <ul>{checkoutChecks.map(check=><li key={check.label}>
   {check.href?<Link className="text-link" href={check.href}>{check.label}</Link>:check.label}
   {' · '}{check.ready?'Ready':'Setup required'}
  </li>)}</ul>
 </section>}
 {summary?.data&&<div className="categories">{Object.entries(summary.data.counts as Record<string,number>).map(([key,value])=><div className="panel" key={key}><h3>{key.replaceAll('_',' ')}</h3><strong>{key==='verified_revenue'?money(value):value.toLocaleString('en-ZA')}</strong></div>)}</div>}
 {alerts?.data&&<section className="panel"><h3>Recent notifications</h3>
  {alerts.data.length>0?<ul>{alerts.data.map(alert=><li key={alert.notification_id}><strong>{alert.title}</strong> · {alert.message}</li>)}</ul>:<p>No notifications yet.</p>}
  <Link className="text-link" href="/admin/notifications">View all notifications</Link>
 </section>}
 {active==='orders'&&rows.map(row=><details key={String(row.order_id)} className="panel">
  <summary>{row.order_reference} · {row.customer} · {money(Number(row.total_amount))}</summary>
  <p>{row.email} · {row.phone}</p>
  {row.address&&<p>{row.address}</p>}
  <ul>{(orderItems[String(row.order_id)]??[]).map(item=>{
   const images=item.products?.product_images??[];
   const image=[...images].sort((a,b)=>a.display_order-b.display_order);
   const photo=image.find(candidate=>candidate.inventory_id===item.inventory_id)
    ??image.find(candidate=>!candidate.inventory_id&&candidate.variant_id===item.variant_id)
    ??image.find(candidate=>!candidate.inventory_id&&!candidate.variant_id);
   return <li key={item.item_id}>{photo&&<Image src={photo.image_url} alt={item.product_name_snapshot} width={56} height={56} unoptimized/>}
    {item.quantity} × {item.product_name_snapshot} · {money(Number(item.unit_price))} each</li>;
  })}</ul>
 </details>)}
 {<AdminPanel key={active} active={active} rows={rows} variants={variants} categories={categories} productImages={productImages} settings={settings} sales={summary?.data.daily??[]} bestSellers={summary?.data.best_sellers??[]} orderStatuses={summary?.data.order_statuses??[]} />}
 {active==='orders'&&!loadError&&(orderPage>1||hasMoreOrders)&&<nav className="buttons" aria-label="Order pages">
  {orderPage>1&&<Link className="button outline" href={'/admin/orders?page='+(orderPage-1)}>Previous orders</Link>}
  {hasMoreOrders&&<Link className="button outline" href={'/admin/orders?page='+(orderPage+1)}>Next orders</Link>}
 </nav>}
 {active==='payments'&&!loadError&&(paymentPage>1||hasMorePayments)&&<nav className="buttons" aria-label="Payment pages">
  {paymentPage>1&&<Link className="button outline" href={'/admin/payments?page='+(paymentPage-1)}>Previous payments</Link>}
  {hasMorePayments&&<Link className="button outline" href={'/admin/payments?page='+(paymentPage+1)}>Next payments</Link>}
 </nav>}
 </div></div></main>;
}
