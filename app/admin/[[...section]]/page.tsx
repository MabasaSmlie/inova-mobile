import Link from 'next/link';
import {notFound} from 'next/navigation';
import {adminUser,database} from '@/lib/server';
import {AdminLogin} from '@/components/workflows';
import {AdminPanel,type AdminRow} from '@/components/admin';
import {AdminPreview} from '@/components/admin-preview';
import {demoMode,money} from '@/lib/catalog';
export const dynamic='force-dynamic';
export const metadata={title:'Administration',robots:{index:false,follow:false}};
const sections=[['products','Products'],['inventory','Inventory'],['orders','Orders'],['whatsapp','WhatsApp Orders'],['payments','Payments'],['promotions','Promotions'],['reviews','Reviews'],['returns','Returns & refunds'],['reports','Sales reports'],['customers','Customers'],['notifications','Notifications'],['settings','Website settings'],['audit_logs','Audit logs']] as const;
const selections:Record<string,string>={
 products:'product_id,model_name,slug,description,screen_size,processor,camera,release_year,is_featured,is_new_arrival,is_active',
 inventory:'inventory_id,variant_id,sku,stock_status,battery_health,condition_grade,selling_price_override,reserved_until',
 orders:'order_id,order_reference,order_source,payment_provider,order_status,fulfilment_status,total_amount,delivery_method,tracking_number,created_at',
 payments:'payment_id,payment_provider,transaction_reference,payment_status,amount,paid_at',
 promotions:'promotion_id,promotion_name,discount_code,discount_type,discount_value,usage_limit,is_active,is_daily_deal,end_date',
 reviews:'review_id,rating,comment,moderation_status',returns:'return_id,reason,return_status,created_at',
 customers:'user_id,email,full_name,phone_number,created_at',notifications:'notification_id,title,message,created_at',
 audit_logs:'action,entity_type,entity_id,created_at'
};
type Props={params:Promise<{section?:string[]}>};
export default async function Admin({params}:Props){
 const path=(await params).section??[];
 if(path[0]==='preview'){
  if(!demoMode||path.length!==1)notFound();
  return <AdminPreview/>;
 }
 const user=await adminUser();
 const db=database();
 if(!user||!db)return <main className="wrap section narrow"><h1>Administration</h1><p>Sign in with an authorised administrator account.</p>{demoMode?<><p className="notice">Connect Supabase and create your administrator account to enable sign-in.</p><Link className="button primary" href="/admin/preview">Open admin preview</Link></>:<AdminLogin/>}<p><Link href="/">Back to store</Link></p></main>;
 const active=path[0]??'dashboard';
 if(path.length>1||(active!=='dashboard'&&!sections.some(([name])=>name===active)))notFound();
 let rows:AdminRow[]=[];
 let variants:AdminRow[]=[];
 let settings:Record<string,unknown>={};
 let loadError=false;
 if(selections[active]){
  const result=await db.from(active==='customers'?'profiles':active).select(selections[active]).limit(100);
  rows=(result.data??[]) as unknown as AdminRow[];loadError=!!result.error;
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
 const summary=(active==='dashboard'||active==='reports')?await db.rpc('sales_summary'):null;
 loadError ||= !!summary?.error;
 return <main className="wrap section"><Link className="text-link" href="/">Back to iNova Mobile</Link><h1>Administration</h1><div className="admin-shell"><nav className="admin-nav" aria-label="Administration"><Link className="button outline" href="/admin">Dashboard</Link>{sections.map(([key,label])=><Link aria-current={active===key?'page':undefined} className={'button '+(key===active?'primary':'outline')} key={key} href={'/admin/'+key}>{label}</Link>)}</nav>
 <div className="admin-content"><h2>{sections.find(([key])=>key===active)?.[1]??'Dashboard'}</h2>
 {loadError&&<p className="notice" role="alert">Some data could not be loaded.</p>}
 {summary?.data&&<div className="categories">{Object.entries(summary.data.counts as Record<string,number>).map(([key,value])=><div className="panel" key={key}><h3>{key.replaceAll('_',' ')}</h3><strong>{key==='verified_revenue'?money(value):value.toLocaleString('en-ZA')}</strong></div>)}</div>}
 <AdminPanel key={active} active={active} rows={rows} variants={variants} settings={settings} sales={summary?.data.daily??[]} bestSellers={summary?.data.best_sellers??[]} orderStatuses={summary?.data.order_statuses??[]} />
 </div></div></main>;
}
