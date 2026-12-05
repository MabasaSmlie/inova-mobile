'use client';
import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import Link from 'next/link';
import {PackageCheck,Truck} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {provinces} from '@/lib/validation';
import {money} from '@/lib/catalog';

type Fields=[string,string,string][];
export async function request(action:string,payload:Record<string,unknown>={}){
 const response=await fetch(action.startsWith('admin-')?'/api/admin/'+action.slice(6):'/api/store/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error??'Please try again.');
 return result;
}
export function FormBox({action,fields,label,onDone,extra={},values={}}:{action:string;fields:Fields;label:string;onDone?:(result:Record<string,string>)=>void;extra?:Record<string,unknown>;values?:Record<string,string>}){
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [visiblePasswords,setVisiblePasswords]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage('');
  try{const result=await request(action,{...Object.fromEntries(new FormData(e.currentTarget)),...extra});setMessage(result.message??'Saved.');onDone?.(result);}
  catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 return <form method="post" onSubmit={submit}>{fields.map(([name,title,type])=><label key={name}>{title}{name==='province'?<select name={name} defaultValue={values[name]??''} required><option value="">Select province</option>{provinces.map(province=><option key={province}>{province}</option>)}</select>:type==='textarea'?<textarea name={name} required maxLength={2000} defaultValue={values[name]}/>:<input name={name} type={type==='password'&&visiblePasswords?'text':type} defaultValue={values[name]} required={!['unit','delivery_instructions','reference'].includes(name)} minLength={type==='password'?(action==='register'?12:8):undefined} autoComplete={name==='email'?'email':type==='password'?(action==='login'||action==='owner-login'?'current-password':'new-password'):undefined}/>}</label>)}{fields.some(([, ,type])=>type==='password')&&<label className="check-row"><input type="checkbox" checked={visiblePasswords} onChange={event=>setVisiblePasswords(event.target.checked)}/>Show passwords</label>}{action==='register'&&<><p className="muted">Use at least 12 characters, including a letter and a number.</p><label className="check-row"><input type="checkbox" name="terms" required/><span>I accept the <Link className="text-link" href="/terms" target="_blank">Terms and Conditions</Link></span></label><label className="check-row"><input type="checkbox" name="privacy" required/><span>I accept the <Link className="text-link" href="/privacy" target="_blank">Privacy Policy</Link></span></label></>}<button className="button primary" disabled={busy}>{busy?'Working…':label}</button>{message&&<p role="status" className="form-status">{message}</p>}</form>;
}
export function AdminLogin(){
 return <FormBox action="owner-login" fields={[[ 'username','Username','text'],['password','Password','password']]} label="Sign in" onDone={()=>window.location.reload()}/>;
}
type SupportRequest={request_id:string;subject:string;message:string;status:string;response?:string;orders?:{order_reference:string}};
export function CustomerSupport(){
 const [tickets,setTickets]=useState<SupportRequest[]|null>(null);
 const [error,setError]=useState('');
 function refresh(){
  request('support').then(result=>{setTickets(result.requests);setError('');}).catch(error=>setError(error.message));
 }
 useEffect(()=>{refresh();},[]);
 return <section className="panel">
  <h2>Online support</h2>
  {error&&<p role="status">{error} {error.startsWith('Sign in')&&<Link className="text-link" href="/login">Sign in</Link>}</p>}
  {tickets&&<>
   <FormBox action="support-request" fields={[[ 'subject','Subject','text'],['reference','Order reference (optional)','text'],['message','How can we help?','textarea']]} label="Send support request" onDone={refresh}/>
   <h3>Your support requests</h3>
   {tickets.length?tickets.map(ticket=><details key={ticket.request_id}><summary>{ticket.subject} · {ticket.status}</summary>
    {ticket.orders&&<p>Order {ticket.orders.order_reference}</p>}<p>{ticket.message}</p>
    {ticket.response&&<p><strong>iNova Mobile reply</strong><br/>{ticket.response}</p>}
   </details>):<p>No support requests yet.</p>}
  </>}
 </section>;
}
type PaymentHandoff={token?:string;endpoint:string;fields:Record<string,string>};
function handOff(result:PaymentHandoff){
 if(result.token)sessionStorage.setItem('inova-tracking',result.token);
 else sessionStorage.removeItem('inova-tracking');
 const form=document.createElement('form');
 form.method='POST';form.action=result.endpoint;
 for(const [key,value] of Object.entries(result.fields)){
  const input=document.createElement('input');
  input.type='hidden';input.name=key;input.value=value;form.append(input);
 }
 document.body.append(form);form.submit();
}
function CheckoutProgress({step}:{step:number}){
 return <ol className="checkout-progress" aria-label="Checkout progress">{['Account','Fulfilment','Address','Review','Payment','Confirmation'].map((label,index)=><li key={label} aria-current={index===step?'step':undefined}>{label}</li>)}</ol>;
}
const address:Fields=[['street','Street address','text'],['unit','Complex or apartment (optional)','text'],['suburb','Suburb','text'],['city','City','text'],['province','Province','text'],['postal','Postal code','text'],['delivery_instructions','Delivery instructions (optional)','text']];
const addressBookFields:Fields=[['recipient_name','Recipient name','text'],['recipient_phone','Contact number','tel'],...address];
const contact:Fields=[['name','Full name','text'],['email','Email address','email'],['phone','Phone number','tel']];
export function Checkout({ids,subtotal,settings,paymentAvailable,items}:{ids:string[];subtotal:number;settings:{delivery_fee?:number|null;collection_address?:string;delivery_estimate?:string;collection_estimate?:string};paymentAvailable:boolean;items:ReactNode}){
 const [addressOptions,setAddressOptions]=useState<SavedAddress[]>([]);
 const [profile,setProfile]=useState<{full_name?:string;email?:string;phone_number?:string}>({});
 const [selectedAddress,setSelectedAddress]=useState('');
 useEffect(()=>{
  let active=true;
  request('account').then(result=>{if(active){
   setAddressOptions(result.addresses);
   setProfile(result.profile??{});
   setSelectedAddress(current=>current||result.addresses.find((item:SavedAddress)=>item.is_default)?.address_id||'');
  }}).catch(()=>{});
  return ()=>{active=false;};
 },[]);
 const savedAddress=addressOptions.find(item=>item.address_id===selectedAddress);
 const [method,setMethod]=useState(settings.collection_address?'collection':'delivery');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [pending,setPending]=useState<{reference:string;total:number;date:string}|null>(null);
 const [quote,setQuote]=useState<{subtotal:number;discount:number;fee:number;fee_pending:boolean;total:number}|null>(null);
 const available=method==='delivery'?settings.delivery_fee!=null:!!settings.collection_address;
 const deliveryPending=method==='delivery'&&(quote?.fee_pending??(settings.delivery_fee==null));
 const shownTotal=quote?.total??(subtotal+(method==='delivery'?settings.delivery_fee??0:0));
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||!available||!paymentAvailable)return;
  const details={...Object.fromEntries(new FormData(e.currentTarget)),ids,method};
  setBusy(true);setMessage('');
  const keyName='inova-payment-attempt:'+ids.slice().sort().join(',');
  try{
   const checkoutKey=sessionStorage.getItem(keyName)??crypto.randomUUID();
   sessionStorage.setItem(keyName,checkoutKey);
   const result=await request('checkout',{...details,expected:Number(shownTotal.toFixed(2)),checkoutKey});
   sessionStorage.removeItem(keyName);
   setPending({reference:result.reference,total:Number(result.total),date:result.createdAt});
   try{
    const bag=JSON.parse(localStorage.getItem('inova-cart')??'[]');
    if(Array.isArray(bag))localStorage.setItem('inova-cart',JSON.stringify(bag.filter(id=>!ids.includes(id))));
   }catch{ /* The submitted order is already saved. */ }
   handOff(result);
  }catch(error){
   const failure=(error as Error).message;
   if(failure==='Review the updated order total'){
    try{
     setQuote(await request('quote',details));
     setMessage('Your total has changed. Review it and select Pay Now to continue.');
    }catch(quoteError){setMessage((quoteError as Error).message);}
   }else{
    if(failure==='This order is no longer eligible for payment.')sessionStorage.removeItem(keyName);
    setMessage(failure);
   }
  }finally{setBusy(false);}
 }
 if(pending)return <section className="panel">
  <h2>Order placed</h2>
  <p>Order reference <strong>{pending.reference}</strong></p>
  <p>Order date {new Date(pending.date).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</p>
  <p>Order status <strong>Awaiting Payment</strong><br/>Payment status <strong>Unpaid</strong></p>
  <p>{deliveryPending?<>Delivery fee to be confirmed · Current total before delivery {money(pending.total)}</>:<>Delivery {money(quote?.fee??0)} · Total {money(pending.total)}</>}</p>
  <p>Your stock is reserved for a limited time. If Payfast did not open, use Pay Now in My Orders.</p>
  <Link className="button primary" href="/orders">View My Orders</Link>
 </section>;
 return <form className="checkout-review" method="post" onSubmit={submit} onChange={()=>{setQuote(null);setMessage('');}}>
 <div className="checkout-details">
 <section className="panel"><fieldset disabled={busy} className="fulfilment-choices">
  <legend>Delivery method</legend>
  {[{id:'delivery',label:'Delivery',Icon:Truck,enabled:settings.delivery_fee!=null},
    {id:'collection',label:'Collection',Icon:PackageCheck,enabled:Boolean(settings.collection_address)}].map(({id,label,Icon,enabled})=>
   <label key={id} className="fulfilment-choice">
    <input type="radio" name="fulfilment" value={id} checked={method===id} disabled={!enabled} onChange={()=>setMethod(id)}/>
    <span className="fulfilment-icon"><Icon size={22}/></span><span><strong>{label}</strong><small>{enabled?id==='delivery'?money(settings.delivery_fee!):'Collect from iNova Mobile':'Currently unavailable'}</small></span>
   </label>)}
 </fieldset></section>
 <section className="panel"><h2>{method==='delivery'?'Delivery and contact details':'Collection and contact details'}</h2>
 <fieldset disabled={busy}>
 <div key={'contact-'+selectedAddress}>{contact.map(([name,title,type])=><label key={name}>{title}<input name={name} type={type} defaultValue={name==='name'?savedAddress?.recipient_name??profile.full_name:name==='phone'?savedAddress?.recipient_phone??profile.phone_number:profile.email} required/></label>)}</div>
 {method==='delivery'&&<>
 {addressOptions.length>0&&<label>Delivery address<select value={selectedAddress} onChange={event=>setSelectedAddress(event.target.value)}><option value="">Enter a new address</option>{addressOptions.map(item=><option key={item.address_id} value={item.address_id}>{item.street}, {item.city}{item.is_default?' (default)':''}</option>)}</select></label>}
 <div key={selectedAddress}>{address.map(([name,title,type])=><label key={name}>{title}{name==='province'?<select name={name} defaultValue={savedAddress?.province??''} required><option value="">Select province</option>{provinces.map(province=><option key={province}>{province}</option>)}</select>:<input name={name} type={type} defaultValue={savedAddress?.[name as keyof SavedAddress]?.toString()??''} required={!['unit','delivery_instructions','reference'].includes(name)}/>}</label>)}</div>
 </>}
 {method==='collection'&&settings.collection_address&&<p>{settings.collection_address}</p>}
 </fieldset>
 </section>
 {available&&(method==='delivery'?settings.delivery_estimate:settings.collection_estimate)&&
  <section className="panel checkout-stock"><h2>{method==='delivery'?'Estimated delivery':'Estimated collection'}</h2><p>{method==='delivery'?settings.delivery_estimate:settings.collection_estimate}</p></section>}
 <section className="panel">
  <details><summary>Discount code or order notes</summary><label>Discount code (optional)<input name="code" maxLength={40} autoComplete="off" placeholder="Store promo code" disabled={busy}/></label><label>Order notes<textarea name="notes" maxLength={500} disabled={busy}/></label></details>
 </section>
 </div>
 <aside className="checkout-summary" aria-label="Order summary">
 <section className="panel">
  <h2>Order summary</h2>
  <dl className="specs checkout-totals">
   <div><dt>Subtotal</dt><dd>{money(quote?.subtotal??subtotal)}</dd></div>
   <div><dt>{method==='collection'?'Collection':'Delivery'}</dt><dd>{available?money(quote?.fee??(method==='delivery'?settings.delivery_fee??0:0)):'Unavailable'}</dd></div>
   {!!quote?.discount&&<div><dt>Discount</dt><dd>−{money(quote.discount)}</dd></div>}
   <div><dt>{available?'Total to pay':'Items total'}</dt><dd><strong>{money(shownTotal)}</strong></dd></div>
  </dl>
  {!available&&<p className="notice">No delivery or collection option is currently available.</p>}
  {!paymentAvailable&&<p className="notice">Online payments are currently unavailable.</p>}
  {paymentAvailable&&<p className="muted">Payfast securely collects your card details and handles any bank verification.</p>}
  <button className="button primary full" disabled={busy||!available||!paymentAvailable}>{busy?'Opening Payfast…':'Pay Now'}</button>
  {message&&<p role="status" className="form-status">{message} <Link className="text-link" href="/orders">My Orders</Link></p>}
 </section>
 <details className="panel checkout-item-details" open>
  <summary>{method==='delivery'?'Items for delivery':'Items for collection'}</summary>
  {items}
 </details>
 </aside></form>;
}
const forms:Record<string,{title:string;fields:Fields;label:string}>={
 login:{title:'Sign in',fields:[['email','Email address','email'],['password','Password','password']],label:'Sign in'},
 register:{title:'Create an account',fields:[['firstName','First name','text'],['lastName','Last name','text'],['email','Email address','email'],['phone','South African mobile number','tel'],['password','Password','password'],['confirmPassword','Confirm password','password']],label:'Create account'},
 'forgot-password':{title:'Forgot password',fields:[['email','Email address','email']],label:'Send reset link'},
 'reset-password':{title:'Set a new password',fields:[['password','New password','password']],label:'Update password'}
};
type AccountActivity={
 notifications:{notification_id:string;title:string;message:string}[];
 reviews:{review_id:string;rating:number;comment:string;moderation_status:string;products?:{model_name:string}}[];
 returns:{return_id:string;reason:string;return_status:string;refund_amount?:number;orders?:{order_reference:string}}[];
 marketing:boolean;
 paymentsAvailable:boolean;
 checkoutSchemaAvailable:boolean;
 orderEmailAvailable:boolean;
 collectionAddress?:string;
};
type SavedAddress={address_id:string;street:string;suburb:string;city:string;province:string;postal:string;recipient_name:string|null;recipient_phone:string|null;unit:string|null;delivery_instructions:string|null;is_default:boolean};
type Order={
 created_at?:string;history?:{status:string;occurred_at:string}[];order_reference:string;order_status:string;
 approval_status?:string;payment_status?:string;payment_deadline?:string;customer_message?:string;rejection_reason?:string;
 fulfilment_status:string;tracking_number?:string;total_amount:number;delivery_method?:string;delivery_fee?:number;delivery_fee_pending?:boolean;discount_amount?:number;
 payment_provider?:string;collection_address?:string;
 payments?:{transaction_reference:string;amount:number;paid_at:string;payment_status:string}[];
 items?:{item_id:string;product_name_snapshot:string;quantity:number;unit_price:number;
  product_details_snapshot:{storage_capacity?:number;colour?:string;condition?:string}}[];
};
const statusLabels:Record<string,string>={placed:'Order placed',
 pending_payment:'Awaiting Payment',payment_expired:'Payment Expired',payment_confirmed:'Payment Confirmed',
 ready_for_collection:'Ready for collection',out_for_delivery:'Out for delivery'};
const labelStatus=(status:string)=>statusLabels[status]??status.replaceAll('_',' ');
function OrderTimeline({order}:{order:Order}){
 if(!order.history?.length)return null;
 return <ol className="order-timeline" aria-label="Order timeline">{[...order.history].sort((left,right)=>left.occurred_at.localeCompare(right.occurred_at)).map((event,index)=><li key={index}><strong>{labelStatus(event.status)}</strong><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</time></li>)}</ol>;
}
function CustomerOrderActions({order,activity,onCancelled}:{order:Order;activity:AccountActivity;onCancelled:()=>void}){
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [now,setNow]=useState(0);
 useEffect(()=>{
  const update=()=>setNow(Date.now());
  const initial=setTimeout(update,0);
  const timer=setInterval(update,1000);
  return ()=>{clearTimeout(initial);clearInterval(timer);};
 },[]);
 const expired=order.order_status==='payment_expired'||(now>0&&Boolean(order.payment_deadline)&&Date.parse(order.payment_deadline!)<=now&&order.order_status==='pending_payment');
 const approved=['automatic','approved'].includes(order.approval_status??'')&&order.order_status==='pending_payment'&&order.payment_status==='unpaid';
 const canCancel=order.approval_status!=='legacy'&&order.order_status==='pending_payment'&&!expired;
 async function change(action:'pay-order'|'cancel-order'){
  if(action==='cancel-order'&&!window.confirm('Cancel this order?'))return;
  setBusy(true);setMessage('');
  try{
   const result=await request(action,{reference:order.order_reference});
   if(action==='pay-order')handOff(result);else onCancelled();
  }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 return <>
  {order.payment_deadline&&approved&&<p>Payment deadline <time dateTime={order.payment_deadline}>{new Date(order.payment_deadline).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})} SAST</time></p>}
  {expired&&<p>Payment expired. <Link className="text-link" href="/shop">Browse phones to place a new order</Link>.</p>}
  <div className="buttons">
   {approved&&!expired&&<button className="button primary" disabled={busy||!now||!activity.paymentsAvailable} onClick={()=>change('pay-order')}>Pay Now</button>}
   {canCancel&&<button className="button outline" disabled={busy} onClick={()=>change('cancel-order')}>Cancel order</button>}
  </div>
  {approved&&!expired&&!activity.paymentsAvailable&&<p>Online payments are currently unavailable.</p>}
  {message&&<p role="status">{message}</p>}
 </>;
}
function downloadReceipt(reference:string,payment:NonNullable<Order['payments']>[number]){
 const receipt=['iNova Mobile payment receipt','Order: '+reference,'Payfast transaction: '+payment.transaction_reference,'Payment status: '+payment.payment_status,'Amount: '+money(Number(payment.amount)),'Payment date: '+new Date(payment.paid_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})].join('\n');
 downloadOrderDocument(reference+'-receipt.txt',receipt);
}
function downloadInvoice(order:Order){
 const items=order.items??[];
 const lines=[
  'iNova Mobile order invoice',
  'Order: '+order.order_reference,
  ...(order.created_at?['Order date: '+new Date(order.created_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})]:[]),
  ...(order.payment_provider==='payfast_sandbox'?['Sandbox transaction']:[]),
  '',
  ...items.map(item=>item.quantity+' × '+item.product_name_snapshot+' at '+money(Number(item.unit_price))),
  '',
  'Subtotal: '+money(items.reduce((total,item)=>total+item.quantity*Number(item.unit_price),0)),
  'Delivery: '+money(Number(order.delivery_fee??0)),
  'Discount: '+money(Number(order.discount_amount??0)),
  'Order total: '+money(Number(order.total_amount)),
  'Payment status: '+(order.payment_status??labelStatus(order.order_status))
 ];
 downloadOrderDocument(order.order_reference+'-invoice.txt',lines.join('\n'));
}
function downloadOrderDocument(filename:string,content:string){
 const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function Customer({page,returnToCheckout,returnToPayment,checkoutDevice,paymentReference}:{page:string;returnToCheckout:boolean;returnToPayment:boolean;checkoutDevice?:string;paymentReference?:string}){
 const router=useRouter();
 const [orders,setOrders]=useState<Order[]>([]);
 const [orderFilter,setOrderFilter]=useState('all');
 const [activity,setActivity]=useState<AccountActivity|null>(null);
 const [updatingPreference,setUpdatingPreference]=useState(false);
 const [savedAddresses,setSavedAddresses]=useState<SavedAddress[]>([]);
 const [status,setStatus]=useState('');
 const [token,setToken]=useState('');
 const [payment,setPayment]=useState<{reference:string;status:string;orderStatus:string;attempt?:string;total:number}|null>(null);
 const [paymentError,setPaymentError]=useState('');
 const [account,setAccount]=useState<{email?:string;full_name?:string;phone_number?:string;role?:string}|null>(null);
 useEffect(()=>{
  if(page==='account'||page==='orders'){
   let active=true;
   let loading=false;
   let signedIn=false;
   async function refresh(initial=false){
    if(loading||(!initial&&(!signedIn||document.hidden)))return;
    loading=true;
    try{
     const result=await request('account');
     if(!active)return;
     signedIn=Boolean(result.profile);
     setAccount(result.profile);
     setOrders(result.orders);
     setSavedAddresses(result.addresses);
     setActivity(result);
    }catch(error){
     if(active&&initial)setStatus((error as Error).message);
    }finally{loading=false;}
   }
   void refresh(true);
   const timer=window.setInterval(()=>void refresh(),45000);
   const onVisible=()=>void refresh();
   document.addEventListener('visibilitychange',onVisible);
   return ()=>{
    active=false;
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange',onVisible);
   };
  }
  if(page==='payment-confirmation'||page==='payment-cancelled'){
   queueMicrotask(()=>setToken(sessionStorage.getItem('inova-tracking')??''));
  }
 },[page]);
 useEffect(()=>{
  if(!page.startsWith('payment-')||!paymentReference)return;
  let active=true;
  let timer:number|undefined;
  async function refresh(remaining:number){
   try{
    const result=await request('payment-status',{reference:paymentReference});
    if(!active)return;
    setPayment(result);
    if(result.orderStatus==='pending_payment'&&remaining>0)
     timer=window.setTimeout(()=>void refresh(remaining-1),3000);
   }catch(error){if(active)setPaymentError((error as Error).message);}
  }
  void refresh(10);
  return ()=>{active=false;window.clearTimeout(timer);};
 },[page,paymentReference]);
 function refreshAddresses(){
  request('account').then(result=>setSavedAddresses(result.addresses)).catch(error=>setStatus(error.message));
 }
 async function toggleMarketing(){
  if(!activity)return;
  setUpdatingPreference(true);setStatus('');
  try{
   const result=await request('marketing-preference',{subscribed:!activity.marketing});
   setActivity({...activity,marketing:result.subscribed});
   setStatus(result.message);
  }catch(error){setStatus((error as Error).message);}finally{setUpdatingPreference(false);}
 }
 const form=forms[page];
 const destination=returnToCheckout?'checkout':returnToPayment?'pay-order':'account';
 const deviceQuery=returnToCheckout&&checkoutDevice?'device='+encodeURIComponent(checkoutDevice):'';
 const returnPath='/'+destination+(deviceQuery?'?'+deviceQuery:'');
 const checkoutQuery=destination==='account'?'':'?next='+destination+(deviceQuery?'&'+deviceQuery:'');
 return <section className={form?"wrap section narrow customer-auth":"wrap section narrow"}>
 {form&&<><h1>{form.title}</h1>{(page==='login'||page==='register')&&returnToCheckout&&<p>Please log in or create an iNova Mobile account to complete your purchase.</p>}<FormBox action={page} fields={form.fields} label={form.label} extra={page==='register'&&checkoutQuery?{next:destination,device:checkoutDevice}:{}} onDone={result=>{if(page==='login'||(page==='register'&&result.signedIn==='yes'))window.location.replace(returnPath);else if(page==='reset-password')router.push('/account');}}/><div className="buttons form-status"><Link className="text-link" href={'/login'+checkoutQuery}>Sign in</Link><Link className="text-link" href={'/register'+checkoutQuery}>Create account</Link><Link className="text-link" href="/forgot-password">Forgot password</Link></div></>}
 {page==='track'&&<><h1>Track your order</h1><p><Link className="text-link" href="/orders">Sign in to view your orders</Link> or use your private tracking key while signed in.</p><FormBox action="track" fields={[['token','Private tracking key','text']]} label="Track order" onDone={result=>setOrders([result.order as unknown as Order])}/></>}
 {page==='account'||page==='orders'?<><h1>{page==='account'?'My account':'My Orders'}</h1>{account?<><p>{account.full_name||account.email}</p><nav className="buttons account-links" aria-label="My account">{account.role==='admin'&&<Link className="button primary" href="/admin">Admin Dashboard</Link>}<Link className="text-link" href="/track">Track orders</Link><Link className="text-link" href="/help">Help Centre</Link><Link className="text-link" href="/forgot-password">Change password</Link>{page==='account'&&<a className="text-link" href="#address-book">Address book</a>}<Link className="text-link" href="/orders">Order history</Link><Link className="text-link" href="/wishlist">Wishlist</Link><button className="button outline" onClick={async()=>{try{await request('logout');router.push('/login');}catch(error){setStatus((error as Error).message);}}}>Sign out</button></nav>{page==='account'&&<><details><summary>Update personal information</summary><FormBox action="profile" fields={[['name','Full name','text'],['phone','Phone number','tel']]} label="Update profile"/></details><section id="address-book"><h2>Delivery addresses</h2>
 {savedAddresses.map(item=><details key={item.address_id}><summary>{item.street}, {item.city}{item.is_default?' (default)':''}</summary>
 <FormBox action="address" fields={addressBookFields} values={Object.fromEntries(Object.entries(item).map(([key,value])=>[key,String(value??'')]))} extra={{id:item.address_id}} label="Update address" onDone={refreshAddresses}/>
 {!item.is_default&&<FormBox action="default-address" fields={[]} extra={{id:item.address_id}} label="Set as default" onDone={refreshAddresses}/>}
 <FormBox action="remove-address" fields={[]} extra={{id:item.address_id}} label="Remove address" onDone={refreshAddresses}/>
 </details>)}
 <details><summary>Add delivery address</summary><FormBox action="address" fields={addressBookFields} label="Save address" onDone={refreshAddresses}/></details>
 </section>{activity&&<section><h2>Account activity</h2>
 <details><summary>Notifications</summary>{activity.notifications.length?activity.notifications.map(item=><p key={item.notification_id}><strong>{item.title}</strong> {item.message}</p>):<p>No notifications.</p>}</details>
 <details><summary>My reviews</summary>{activity.reviews.length?activity.reviews.map(item=><p key={item.review_id}><strong>{item.products?.model_name} {item.rating}/5</strong> {item.comment} ({item.moderation_status})</p>):<p>No reviews submitted.</p>}</details>
 <details><summary>Returns and refunds</summary>{activity.returns.length?activity.returns.map(item=><p key={item.return_id}><strong>{item.orders?.order_reference}</strong> {item.reason} ({item.return_status}){item.refund_amount!=null?' '+money(Number(item.refund_amount)):''}</p>):<p>No returns requested.</p>}</details>
 <details><summary>Notification preferences</summary><p>Optional newsletters and offers</p><button className="button outline" type="button" disabled={updatingPreference} onClick={toggleMarketing}>{activity.marketing?'Unsubscribe':'Subscribe'}</button></details>
 </section>}</>}</>:<Link className="button primary" href="/login">Sign in</Link>}{status&&<p role="status">{status}</p>}</>:null}
 {page==='orders'&&activity&&<>
  {!activity.checkoutSchemaAvailable&&<p className="notice">Checkout and payments are unavailable until the store finishes setup.</p>}
  {!activity.orderEmailAvailable&&<p className="notice">Order email is unavailable. Updates will appear here and in your account notifications.</p>}
  {activity.notifications.length>0&&<details><summary>Recent order notifications</summary>{activity.notifications.map(item=><p key={item.notification_id}><strong>{item.title}</strong> {item.message}</p>)}</details>}
  <label>Show orders<select value={orderFilter} onChange={event=>setOrderFilter(event.target.value)}>
   <option value="all">All orders</option><option value="pending_payment">Awaiting payment</option>
   <option value="rejected">Rejected</option><option value="payment_confirmed">Paid</option><option value="payment_expired">Expired</option>
   <option value="cancelled">Cancelled</option>
  </select></label>
  {orders.length===0&&<p>You have no orders yet. <Link className="text-link" href="/shop">Shop iPhones</Link></p>}
 </>}
 {orders.filter(order=>page!=='orders'||orderFilter==='all'||order.order_status===orderFilter)
 .map(order=><article className="panel confirmation-order" key={order.order_reference}>
  <h3>{order.order_reference}</h3>
  {order.created_at&&<p><time dateTime={order.created_at}>{new Date(order.created_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</time></p>}
  <p><strong>{labelStatus(order.order_status)}</strong><br/>Payment · {order.payment_status??'See order status'}<br/>
   Fulfilment · {labelStatus(order.fulfilment_status)} · {order.delivery_method}<br/>
   {order.delivery_fee_pending?<>Delivery fee to be confirmed<br/></>:order.delivery_fee!=null&&<>Delivery · {money(Number(order.delivery_fee))}<br/></>}
   {Number(order.discount_amount)>0&&<>Discount · {money(Number(order.discount_amount))}<br/></>}
   {order.delivery_fee_pending?'Current total before delivery':'Total'} · {money(Number(order.total_amount))}</p>
  {order.order_status==='rejected'&&<p>This historical order was closed without payment. <Link className="text-link" href="/shop">Browse iPhones</Link></p>}
  {order.rejection_reason&&<p>{order.rejection_reason}</p>}
  {order.customer_message&&<p>{order.customer_message}</p>}
  {page==='orders'&&activity?.checkoutSchemaAvailable&&<CustomerOrderActions order={order} activity={activity} onCancelled={()=>{
   request('account').then(result=>{setOrders(result.orders);setActivity(result);}).catch(error=>setStatus(error.message));
  }}/>}
  <details><summary>Order timeline</summary><OrderTimeline order={order}/></details>
  {page==='orders'&&Boolean(order.items?.length)&&order.payments?.some(payment=>['confirmed','refunded'].includes(payment.payment_status))&&
   <button type="button" className="button outline" onClick={()=>downloadInvoice(order)}>Download invoice</button>}
  {order.payment_provider==='payfast_sandbox'&&<p className="notice">Payfast sandbox transaction</p>}
  {order.delivery_method==='collection'&&order.fulfilment_status==='ready_for_collection'&&activity?.collectionAddress&&<p>Collection address · {activity.collectionAddress}</p>}
 {order.tracking_number&&<p>Courier tracking · {order.tracking_number}</p>}
 {order.collection_address&&<p>Collection address · {order.collection_address}</p>}
 {order.payments?.filter(payment=>['confirmed','refunded'].includes(payment.payment_status)).map(payment=><details key={payment.transaction_reference}><summary>Payment receipt</summary><button className="button outline" onClick={()=>downloadReceipt(order.order_reference,payment)}>Download receipt</button><p>{money(Number(payment.amount))} · {payment.payment_status}<br/>Payfast reference {payment.transaction_reference}<br/>{new Date(payment.paid_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</p></details>)}
 {order.items?.map(item=><details key={item.item_id}><summary>{item.product_name_snapshot} · Qty {item.quantity} · {money(Number(item.unit_price))}</summary><p>{item.product_details_snapshot.storage_capacity}GB · {item.product_details_snapshot.colour} · {item.product_details_snapshot.condition}</p>{['delivered','collected'].includes(order.fulfilment_status)&&<><FormBox action="review" fields={[['rating','Rating (1 to 5)','number'],['comment','Review','text']]} extra={{item:item.item_id}} label="Submit review"/><FormBox action="return" fields={[['reason','Return reason','text']]} extra={{item:item.item_id}} label="Request a return"/></>}</details>)}</article>)}
 {page.startsWith('payment-')&&<><CheckoutProgress step={5}/><h1>{payment?.status==='paid'?'Order confirmed':
  payment?.attempt==='failed'?'Payment unsuccessful':payment?.attempt==='cancelled'?'Payment cancelled':'Payment status'}</h1>
 {payment&&<p>Order <strong>{payment.reference}</strong> · {money(payment.total)}</p>}
 <p role="status">{payment?.status==='paid'?'Your payment was verified and your order is confirmed.':
  paymentError|| (payment&&payment.orderStatus!=='pending_payment'?labelStatus(payment.orderStatus):
  page==='payment-confirmation'&&!payment?.attempt?'Waiting for Payfast to verify your payment.':'Open My Orders to check your status or retry before the payment deadline.')}</p>
 {token&&<div className="panel"><strong>Private tracking key</strong><p style={{overflowWrap:'anywhere'}}>{token}</p><Link className="text-link" href="/track">Track this order</Link></div>}<Link className="button primary" href="/orders">My Orders</Link></>}
 </section>;
}
