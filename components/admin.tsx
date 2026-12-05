'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {ResponsiveContainer,LineChart,Line,BarChart,Bar,XAxis,YAxis,Tooltip} from 'recharts';
import {request} from './workflows';
import Image from 'next/image';
export type AdminRow=Record<string,string|number|boolean|null>;
export type ProductImage={image_id:string;product_id:string;image_url:string;alt_text:string|null};
function ProductPictures({products,images}:{products:AdminRow[];images:ProductImage[]}){
 const router=useRouter();
 const [product,setProduct]=useState('');
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 async function upload(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget;
  setBusy(true);setStatus('');
  try{
   const response=await fetch('/api/admin/image',{method:'POST',body:new FormData(form)});
   const result=await response.json();
   setStatus(result.message??result.error);
   if(response.ok){form.reset();router.refresh();}
  }catch{setStatus('Upload failed.');}finally{setBusy(false);}
 }
 async function remove(image:ProductImage){
  setBusy(true);setStatus('');
  try{
   const result=await request('admin-image-remove',{product:image.product_id,image:image.image_id});
   setStatus(result.message);router.refresh();
  }catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
 }
 return <section><h3>Product pictures</h3>
  <label>Product<select value={product} onChange={event=>{setProduct(event.target.value);setStatus('');}}>
   <option value="">Choose a product</option>
   {products.map(row=><option key={String(row.product_id)} value={String(row.product_id)}>{row.model_name}</option>)}
  </select></label>
  {product&&<><form className="panel" key={product} onSubmit={upload}>
   <input type="hidden" name="product" value={product}/>
   <label>Variant ID (optional)<input name="variant"/></label>
   <label>Inventory device ID (optional)<input name="inventory"/></label>
   <label>Image description (optional)<input name="alt" maxLength={200}/></label>
   <label>Image<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required/></label>
   <button className="button primary" disabled={busy}>Upload picture</button>
  </form>
  {images.filter(image=>image.product_id===product).map(image=><details key={image.image_id} className="panel">
   <summary>{image.alt_text||'Product picture'}</summary>
   <Image src={image.image_url} alt={image.alt_text??'Product picture'} width={140} height={140} unoptimized style={{objectFit:'contain'}}/>
   <form onSubmit={upload}>
    <input type="hidden" name="product" value={product}/>
    <input type="hidden" name="replace" value={image.image_id}/>
    <label>Replacement picture<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required/></label>
    <button className="button primary" disabled={busy}>Replace picture</button>
   </form>
   <button type="button" className="button outline" disabled={busy} onClick={()=>remove(image)}>Remove picture</button>
  </details>)}</>}
  <p role="status">{status}</p>
 </section>;
}
type Field=[string,string,string?];
function Edit({action,fields,record={},label,options={}}:{action:string;fields:Field[];record?:AdminRow;label:string;options?:Record<string,string[]>}){
 const router=useRouter();
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setStatus('');
  try{const result=await request('admin-'+action,{...record,...Object.fromEntries(new FormData(event.currentTarget))});setStatus(result.message);router.refresh();}
  catch(error){setStatus((error as Error).message);}finally{setBusy(false);}
 }
 return <form className="panel" onSubmit={save}>{fields.map(([name,title,type='text'])=><label key={name}>{title}
 {options[name]?<select name={name} defaultValue={String(record[name]??'')} required><option value="">Select</option>{options[name].map(option=><option key={option} value={option}>{name==='stock_status'?stockLabels[option]:option}</option>)}</select>:type==='textarea'?<textarea name={name} defaultValue={String(record[name]??'')}/>:<input name={name} type={type} step={type==='number'?'any':undefined} defaultValue={String(record[name]??'')} required={!['description','category_id','watch_case_size','connectivity','material','screen_size','processor','camera','release_year','storage_capacity','colour','models','product_ids','battery_health','condition_grade','imei_number','serial_number','purchase_cost','selling_price_override','discount_price','warranty_months','tracking_number','usage_limit','end_date','street','suburb','city','province','postal','expected'].includes(name)&&!action.includes('settings')}/>}</label>)}
 <button className="button primary" disabled={busy}>{label}</button>{status&&<p className="form-status" role="status">{status}</p>}</form>;
}
const productFields:Field[]=[['model_name','Model name'],['slug','URL slug'],['description','Description','textarea'],['screen_size','Display size'],['processor','Processor'],['camera','Camera'],['release_year','Release year','number'],['is_featured','Featured'],['is_new_arrival','New arrival'],['is_active','Visible on storefront']];
const variantFields:Field[]=[['product_id','Product ID'],['sku','Variant SKU'],['storage_capacity','Storage (GB)','number'],['colour','Colour'],['condition','Condition'],['price','Selling price','number'],['discount_price','Discount price','number'],['warranty_months','Warranty (months)','number']];
const stockFields:Field[]=[['variant_id','Variant ID'],['sku','Device SKU'],['imei_number','IMEI'],['serial_number','Serial number'],['battery_health','Battery health','number'],['condition_grade','Condition grade'],['purchase_cost','Purchase cost','number'],['selling_price_override','Selling price override','number'],['stock_status','Stock status']];
const productOptions={is_featured:['true','false'],is_new_arrival:['true','false'],is_active:['true','false']};
const stockOptions={stock_status:['available','unavailable']};
const stockLabels:Record<string,string>={available:'In stock',unavailable:'Unavailable',reserved:'Reserved',sold:'Sold'};
const promotionFields:Field[]=[['promotion_name','Promotion name'],['discount_code','Discount code'],['discount_type','Discount type'],['discount_value','Value','number'],['usage_limit','Usage limit','number'],['end_date','Expiry date','date'],['is_daily_deal','Show in Daily Deals'],['is_active','Active']];
function Table({rows}:{rows:AdminRow[]}){
 const keys=Object.keys(rows[0]??{});
 return rows.length?<div className="table-scroll"><table><thead><tr>{keys.map(key=><th key={key}>{key.replaceAll('_',' ')}</th>)}</tr></thead><tbody>{rows.map((item,i)=><tr key={i}>{keys.map(key=><td key={key}>{String((key==='stock_status'?stockLabels[String(item[key])]??item[key]:item[key])??'—')}</td>)}</tr>)}</tbody></table></div>:<p>No records to display.</p>;
}
export function AdminPanel({active,rows,variants,categories=[],productImages=[],settings,sales,bestSellers,orderStatuses}:{active:string;rows:AdminRow[];variants:AdminRow[];categories?:AdminRow[];productImages?:ProductImage[];settings:Record<string,unknown>;sales:{day:string;revenue:number}[];bestSellers:{name:string;value:number}[];orderStatuses:{name:string;value:number}[]}){
 const router=useRouter();
 useEffect(()=>{
  if(!['dashboard','orders','notifications'].includes(active))return;
  const timer=window.setInterval(()=>{if(!document.hidden)router.refresh();},45000);
  return ()=>window.clearInterval(timer);
 },[active,router]);
 const departmentFields:Field[]=categories.length?[[ 'product_type','Product type'],['category_id','Category ID (see Categories)'],['specifications','Specifications (one name: value per line)','textarea']]:[];
 const watchFields:Field[]=categories.length?[[ 'watch_case_size','Watch case size'],['connectivity','Connectivity'],['material','Material']]:[];
 const [stockStatus,setStockStatus]=useState('');
 const displayedRows=active==='inventory'&&stockStatus?rows.filter(row=>row.stock_status===stockStatus):rows;
 const [start,setStart]=useState('');
 const [end,setEnd]=useState('');
 const [period,setPeriod]=useState('day');
 const [signOutError,setSignOutError]=useState('');
 const filtered=sales.filter(row=>(!start||row.day>=start)&&(!end||row.day<=end));
 const grouped=new Map<string,number>();
 for(const row of filtered){
  const date=new Date(row.day+'T00:00:00Z');
  if(period==='week')date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  const key=period==='month'?row.day.slice(0,7):date.toISOString().slice(0,10);
  grouped.set(key,(grouped.get(key)??0)+Number(row.revenue));
 }
 const revenue=[...grouped].map(([day,amount])=>({day,revenue:Math.round(amount*100)/100}));
 function csv(){
  const content=['date,revenue',...revenue.map(row=>row.day+','+row.revenue)].join('\n');
  const url=URL.createObjectURL(new Blob([content],{type:'text/csv'}));
  const a=document.createElement('a');a.href=url;a.download='inova-sales.csv';a.click();URL.revokeObjectURL(url);
 }
 return <>
 {['dashboard','reports'].includes(active)&&<section className="section"><h3>Verified revenue</h3><div className="buttons"><label>Group by<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></label><label>From<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>To<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label><button className="button outline" onClick={csv}>Export CSV</button></div>{filtered.length?<div style={{height:280}}><ResponsiveContainer><LineChart data={revenue}><XAxis dataKey="day"/><YAxis/><Tooltip/><Line dataKey="revenue" stroke="#0071e3"/></LineChart></ResponsiveContainer></div>:<p>No verified sales for this date range.</p>}</section>}
 {['dashboard','reports'].includes(active)&&<div className="split">
  {([['Best-selling iPhones',bestSellers],['Order status distribution',orderStatuses]] as const).map(([title,data])=><section className="panel" key={String(title)}><h3>{String(title)}</h3>{data.length?<div style={{height:240}}><ResponsiveContainer><BarChart data={data}><XAxis dataKey="name" /><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="value" fill="#0071e3"/></BarChart></ResponsiveContainer></div>:<p>No data available yet.</p>}</section>)}
 </div>}
 {active==='products'&&<div className="split"><div><h3>Add product</h3><Edit action="product" fields={[...productFields,...departmentFields]} options={{...productOptions,product_type:['iphone','watch','accessory','bundle']}} record={{is_active:false,is_featured:false,is_new_arrival:false}} label="Add product"/>{rows.map(row=><details key={String(row.product_id)}><summary>Edit {row.model_name}</summary><Edit action="product" fields={[...productFields,...departmentFields]} options={{...productOptions,product_type:['iphone','watch','accessory','bundle']}} record={row} label="Save product"/></details>)}</div>
 <div><h3>Add variant</h3><Edit action="variant" fields={[...variantFields,...watchFields]} options={{condition:['Brand-new','Pre-owned']}} label="Add variant"/>{variants.map(row=><details key={String(row.variant_id)}><summary>Edit {row.sku}</summary><Edit action="variant" fields={[...variantFields,...watchFields]} options={{condition:['Brand-new','Pre-owned']}} record={row} label="Save variant"/></details>)}
 <ProductPictures products={rows} images={productImages}/></div></div>}
 {active==='categories'&&<>
  <Edit action="category" fields={[[ 'category_name','Category name'],['slug','URL slug'],['description','Description','textarea'],['is_active','Active']]} options={{is_active:['true','false']}} record={{is_active:true}} label="Add category"/>
  {rows.map(row=><details key={String(row.category_id)}><summary>Edit {row.category_name}</summary>
   <Edit action="category" fields={[[ 'category_name','Category name'],['slug','URL slug'],['description','Description','textarea'],['is_active','Active']]} options={{is_active:['true','false']}} record={row} label="Save category"/>
  </details>)}
 </>}
 {active==='products'&&categories.length>0&&<details><summary>Accessory compatibility</summary>
  <Edit action="compatibility" fields={[[ 'variant_id','Accessory variant ID'],['models','Compatible product model names, separated by commas']]} label="Save compatibility"/>
  <Table rows={categories}/>
 </details>}
 {active==='accessory-stock'&&<>
  <h3>Receive stock</h3><Edit action="accessory-stock" fields={[[ 'variant_id','Accessory or combo variant ID'],['quantity','Units received','number'],['purchase_cost','Purchase cost per unit','number'],['threshold','Low-stock threshold','number']]} record={{threshold:5}} label="Add units"/>
  <details><summary>Configure a pre-packed combo</summary>
   <p>Create the combo in Products, set its variant price, and list the component variant IDs and quantities before receiving stock.</p>
   <Edit action="combo" fields={[[ 'product_id','Combo product ID'],['components','Components, entered as variant ID:quantity and separated by commas']]} label="Save combo contents"/>
  </details>
 </>}
 {active==='inventory'&&<><label>Stock status<select value={stockStatus} onChange={event=>setStockStatus(event.target.value)}>
 <option value="">All stock statuses</option>
 {Object.entries(stockLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
 </select></label>
 <p role="status">{displayedRows.length} of {rows.length} loaded devices shown</p>
 <details><summary>Add a device</summary><Edit action="stock" fields={stockFields} options={stockOptions} record={{stock_status:'unavailable'}} label="Add device"/></details>{displayedRows.filter(row=>!['reserved','sold'].includes(String(row.stock_status))).map(row=><details key={String(row.inventory_id)}><summary>Edit {row.sku}</summary><Edit action="stock" fields={stockFields.filter(([key])=>!['imei_number','serial_number','purchase_cost'].includes(key))} options={stockOptions} record={row} label="Save device"/></details>)}<details><summary>Find a variant ID</summary><Table rows={variants}/></details></>}
 {active==='orders'&&rows.filter(row=>row.order_status==='payment_confirmed').map(row=><details key={String(row.order_id)}><summary>Update {row.order_reference}</summary><Edit action="order" fields={[[ 'fulfilment_status','Fulfilment status'],['tracking_number','Courier tracking number']]} record={row} options={{fulfilment_status:['processing','packed','ready_for_collection','shipped','out_for_delivery','delivered','collected']}} label="Update order"/></details>)}
 {active==='orders'&&rows.filter(row=>row.order_status==='pending_payment').map(row=><details key={String(row.order_id)}><summary>Cancel unpaid order {row.order_reference}</summary><p>Cancelling releases the reserved stock.</p><Edit action="cancel-unpaid-order" fields={[]} record={row} label="Cancel order"/></details>)}
 {active==='promotions'&&<><Edit action="promotion" fields={promotionFields} options={{discount_type:['percentage','fixed'],is_active:['true','false'],is_daily_deal:['true','false']}} record={{is_active:false,is_daily_deal:false}} label="Add promotion"/>{rows.map(row=><details key={String(row.promotion_id)}><summary>Edit {row.promotion_name}</summary><Edit action="promotion" fields={promotionFields} options={{discount_type:['percentage','fixed'],is_active:['true','false'],is_daily_deal:['true','false']}} record={{...row,end_date:String(row.end_date??'').slice(0,10)}} label="Save promotion"/>{typeof row.product_ids==='string'&&<Edit action="promotion-products" fields={[[ 'product_ids','Eligible product IDs, separated by commas (blank applies to all products)']]} record={row} label="Save eligible products"/>}</details>)}</>}
 {active==='reviews'&&rows.map(row=><details key={String(row.review_id)}><summary>Moderate review · {row.rating} stars</summary><p>{row.comment}</p><Edit action="review" fields={[[ 'moderation_status','Moderation status']]} record={row} options={{moderation_status:['pending','approved','rejected']}} label="Save decision"/></details>)}
 {active==='returns'&&rows.map(row=><details key={String(row.return_id)}><summary>Return · {row.reason}</summary><Edit action="return" fields={[[ 'return_status','Return status']]} record={row} options={{return_status:['requested','approved','rejected','received','closed']}} label="Save status"/><Edit action="refund" fields={[[ 'provider_reference','Confirmed provider refund reference'],['amount','Refund amount','number']]} record={{return_id:row.return_id}} label="Record refund"/></details>)}
 {active==='settings'&&<Edit action="settings" fields={[[ 'announcement','Announcement'],['banner_title','Promotional banner title'],['banner_text','Promotional banner text','textarea'],['collection_address','Collection address'],['delivery_fee','Delivery fee (ZAR)','number'],['delivery_estimate','Estimated delivery'],['collection_estimate','Estimated collection'],['reservation_minutes','Stock reservation (minutes, default 30)','number'],['privacy','Privacy policy','textarea'],['terms','Terms','textarea'],['returns','Returns and refunds policy','textarea'],['warranty','Warranty policy','textarea']]} record={settings as AdminRow} label="Save settings"/>}
 {active==='support'&&rows.filter(row=>row.status==='open').map(row=><details key={String(row.request_id)}>
  <summary>Reply to {row.subject}</summary><p>{row.message}</p>
  <Edit action="support" fields={[[ 'response','Reply to customer','textarea']]} record={{request_id:row.request_id}} label="Send reply and resolve"/>
 </details>)}
 {active==='payments'&&rows.filter(row=>row.payment_status==='review'&&!row.reconciled_at).map(row=><details key={String(row.payment_id)}>
  <summary>Reconcile payment {row.transaction_reference}</summary>
  <p>Record the reference after confirming the full refund in Payfast.</p>
  <Edit action="reconcile-payment" fields={[[ 'reference','Confirmed Payfast refund reference']]} record={{payment:row.payment_id}} label="Record refund"/>
 </details>)}
 {!['dashboard','reports','settings'].includes(active)&&<Table rows={displayedRows}/>}
 <button className="button outline load" onClick={async()=>{setSignOutError('');try{await request('logout');router.push('/login');}catch{setSignOutError('Sign-out failed.');}}}>Sign out</button>
 {signOutError&&<p role="status">{signOutError}</p>}
 </>;
}
