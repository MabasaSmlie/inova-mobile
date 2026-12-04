'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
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
 return <form onSubmit={submit}>{fields.map(([name,title,type])=><label key={name}>{title}{name==='province'?<select name={name} defaultValue={values[name]??''} required><option value="">Select province</option>{provinces.map(province=><option key={province}>{province}</option>)}</select>:<input name={name} type={type==='password'&&visiblePasswords?'text':type} defaultValue={values[name]} required={!['unit','delivery_instructions'].includes(name)} minLength={type==='password'?(action==='register'?12:8):undefined} autoComplete={name==='email'?'email':type==='password'?(action==='login'||action==='owner-login'?'current-password':'new-password'):undefined}/>}</label>)}{fields.some(([, ,type])=>type==='password')&&<label className="check-row"><input type="checkbox" checked={visiblePasswords} onChange={event=>setVisiblePasswords(event.target.checked)}/>Show passwords</label>}{action==='register'&&<><p className="muted">Use at least 12 characters, including a letter and a number.</p><label className="check-row"><input type="checkbox" name="terms" required/><span>I accept the <Link className="text-link" href="/terms" target="_blank">Terms and Conditions</Link></span></label><label className="check-row"><input type="checkbox" name="privacy" required/><span>I accept the <Link className="text-link" href="/privacy" target="_blank">Privacy Policy</Link></span></label></>}<button className="button primary" disabled={busy}>{busy?'Working…':label}</button>{message&&<p role="status" className="form-status">{message}</p>}</form>;
}
export function AdminLogin(){
 return <FormBox action="owner-login" fields={[[ 'username','Username','text'],['password','Password','password']]} label="Sign in" onDone={()=>window.location.reload()}/>;
}
type PaymentHandoff={token:string;endpoint:string;fields:Record<string,string>};
function handOff(result:PaymentHandoff){
 sessionStorage.setItem('inova-tracking',result.token);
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
export function Checkout({ids,subtotal,settings,demo,clear}:{ids:string[];subtotal:number;settings:{delivery_fee?:number|null;collection_address?:string};demo:boolean;clear:()=>void}){
 const [addressOptions,setAddressOptions]=useState<SavedAddress[]>([]);
 const [selectedAddress,setSelectedAddress]=useState('');
 useEffect(()=>{
  if(demo)return;
  let active=true;
  request('account').then(result=>{if(active)setAddressOptions(result.addresses);}).catch(()=>{});
  return ()=>{active=false;};
 },[demo]);
 const savedAddress=addressOptions.find(item=>item.address_id===selectedAddress);
 const [method,setMethod]=useState(demo||settings.collection_address?'collection':'delivery');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [pending,setPending]=useState<{reference:string;total:number;token?:string}|null>(null);
 const [quote,setQuote]=useState<{subtotal:number;discount:number;fee:number;total:number}|null>(null);
 const router=useRouter();
 const available=demo||(method==='delivery'?settings.delivery_fee!=null:!!settings.collection_address);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage('');
  const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
  const action=submitter?.value==='quote'?'quote':'checkout';
  try{
   const result=await request(demo?'demo-'+action:action,{...Object.fromEntries(new FormData(e.currentTarget)),ids,method,expected:quote?.total});
   if(action==='quote'){setQuote(result);return;}
   setPending({reference:result.reference,total:Number(result.total),token:result.token});
  }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 if(pending)return <section className="panel">
  <h2>{demo?'Demo order placed':'Order placed'}</h2><CheckoutProgress step={4}/>
  <p>Order reference <strong>{pending.reference}</strong></p>
  <p>Amount due <strong>{money(pending.total)}</strong></p>
  <p>{demo?'This payment is a simulation.':'Your order is awaiting payment. Continue to Payfast to pay securely.'}</p>
  <button className="button primary" disabled={busy} onClick={async()=>{
   if(pending.token){
    setBusy(true);setMessage('');
    try{handOff(await request('resume-payment',{token:pending.token}));}
    catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
    return;
   }
   sessionStorage.setItem('inova-last-order',pending.reference);
   clear();
   router.push('/payment-confirmation?demo=1');
  }}>{demo?'Simulate payment':'Continue to Payfast'}</button>
  {message&&<p role="status">{message} <Link className="text-link" href="/login?next=checkout">Sign in again</Link></p>}
 </section>;
 return <form className="panel" onSubmit={submit} onChange={()=>setQuote(null)}><h2>Delivery and order review</h2><CheckoutProgress step={quote?3:method==='delivery'?2:1}/>
 {demo&&<p className="notice">Development simulation. No money will be collected or order fulfilled. Use test contact information.</p>}
 <div key={selectedAddress}>{contact.map(([name,title,type])=><label key={name}>{title}<input name={name} type={type} defaultValue={name==='name'?savedAddress?.recipient_name??'':name==='phone'?savedAddress?.recipient_phone??'':''} required/></label>)}</div>
 <label>Fulfilment<select value={method} onChange={e=>setMethod(e.target.value)}><option value="collection">Collection</option><option value="delivery">Delivery</option></select></label>
 {method==='delivery'&&<>
 {addressOptions.length>0&&<label>Delivery address<select value={selectedAddress} onChange={event=>setSelectedAddress(event.target.value)}><option value="">Enter a new address</option>{addressOptions.map(item=><option key={item.address_id} value={item.address_id}>{item.street}, {item.city}{item.is_default?' (default)':''}</option>)}</select></label>}
 <div key={selectedAddress}>{address.map(([name,title,type])=><label key={name}>{title}{name==='province'?<select name={name} defaultValue={savedAddress?.province??''} required><option value="">Select province</option>{provinces.map(province=><option key={province}>{province}</option>)}</select>:<input name={name} type={type} defaultValue={savedAddress?.[name as keyof SavedAddress]?.toString()??''} required={!['unit','delivery_instructions'].includes(name)}/>}</label>)}</div>
 </>}
 {method==='collection'&&settings.collection_address&&<p>{settings.collection_address}</p>}
 <label>Discount code<input name="code" maxLength={40}/></label><label>Order notes<textarea name="notes" maxLength={500}/></label>
 <p>Subtotal {money(quote?.subtotal??subtotal)} · Delivery {money(quote?.fee??(method==='delivery'?settings.delivery_fee??0:0))}{quote?' · Discount '+money(quote.discount):''}</p>
 <p><strong>Total {money(quote?.total??(subtotal+(method==='delivery'?settings.delivery_fee??0:0)))}</strong></p>
 {!available&&<p className="notice">This fulfilment option is unavailable. Choose another option or contact iNova Mobile.</p>}
 <div className="buttons"><button value="quote" className="button outline" disabled={busy||!available}>Review total</button><button value="pay" className="button primary" disabled={busy||!available||!quote}>{demo?'Place demo order':'Place order'}</button></div>{message&&<p role="status" className="form-status">{message}</p>}</form>;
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
};
type SavedAddress={address_id:string;street:string;suburb:string;city:string;province:string;postal:string;recipient_name:string|null;recipient_phone:string|null;unit:string|null;delivery_instructions:string|null;is_default:boolean};
type Order={created_at?:string;history?:{status:string;occurred_at:string}[];order_reference:string;order_status:string;fulfilment_status:string;tracking_number?:string;total_amount:number;delivery_method?:string;payment_provider?:string;collection_address?:string;payments?:{transaction_reference:string;amount:number;paid_at:string;payment_status:string}[];items?:{item_id:string;product_name_snapshot:string;product_id?:string}[]};
function OrderTimeline({order}:{order:Order}){
 if(!order.history?.length)return null;
 const statusLabels:Record<string,string>={placed:'Order placed',pending_payment:'Awaiting payment',payment_confirmed:'Payment confirmed',ready_for_collection:'Ready for collection',out_for_delivery:'Out for delivery'};
 return <ol className="order-timeline" aria-label="Order timeline">{[...order.history].sort((left,right)=>left.occurred_at.localeCompare(right.occurred_at)).map((event,index)=><li key={index}><strong>{statusLabels[event.status]??event.status.replaceAll('_',' ')}</strong><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</time></li>)}</ol>;
}
function downloadReceipt(reference:string,payment:NonNullable<Order['payments']>[number]){
 const receipt=['iNova Mobile payment receipt','Order: '+reference,'Payfast transaction: '+payment.transaction_reference,'Payment status: '+payment.payment_status,'Amount: '+money(Number(payment.amount)),'Payment date: '+new Date(payment.paid_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})].join('\n');
 const url=URL.createObjectURL(new Blob([receipt],{type:'text/plain'}));
 const link=document.createElement('a');link.href=url;link.download=reference+'-receipt.txt';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function Customer({page,returnToCheckout,returnToPayment}:{page:string;returnToCheckout:boolean;returnToPayment:boolean}){
 const router=useRouter();
 const [orders,setOrders]=useState<Order[]>([]);
 const [activity,setActivity]=useState<AccountActivity|null>(null);
 const [updatingPreference,setUpdatingPreference]=useState(false);
 const [savedAddresses,setSavedAddresses]=useState<SavedAddress[]>([]);
 const [status,setStatus]=useState('');
 const [token,setToken]=useState('');
 const [demoRef,setDemoRef]=useState('');
 const [account,setAccount]=useState<{email?:string;full_name?:string;phone_number?:string}|null>(null);
 useEffect(()=>{
  if(page==='account'||page==='orders'){
   request('account').then(result=>{setAccount(result.profile);setOrders(result.orders);setSavedAddresses(result.addresses);setActivity(result);}).catch(error=>setStatus(error.message));
  }
  if(page==='pay-order'){
   const key=window.location.hash.slice(1)||sessionStorage.getItem('inova-assisted-payment')||'';
   if(key)sessionStorage.setItem('inova-assisted-payment',key);
   if(key)request('track',{token:key}).then(result=>{setOrders([result.order]);setToken(key);}).catch(error=>setStatus(error.message));
  }
  if(page==='payment-confirmation'||page==='payment-cancelled'){
   queueMicrotask(()=>{setDemoRef(sessionStorage.getItem('inova-last-order')??'');setToken(sessionStorage.getItem('inova-tracking')??'');});
  }
 },[page]);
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
 const returnPath=returnToCheckout?'/checkout':returnToPayment?'/pay-order':'/account';
 const checkoutQuery=returnToCheckout?'?next=checkout':returnToPayment?'?next=pay-order':'';
 return <section className="wrap section narrow">
 {form&&<><h1>{form.title}</h1>{(page==='login'||page==='register')&&returnToCheckout&&<p>Please log in or create an iNova Mobile account to complete your purchase.</p>}<FormBox action={page} fields={form.fields} label={form.label} extra={page==='register'&&checkoutQuery?{next:returnPath.slice(1)}:{}} onDone={result=>{if(page==='login'||(page==='register'&&result.signedIn==='yes'))window.location.assign(returnPath);else if(page==='reset-password')router.push('/account');}}/><div className="buttons form-status"><Link className="text-link" href={'/login'+checkoutQuery}>Sign in</Link><Link className="text-link" href={'/register'+checkoutQuery}>Create account</Link><Link className="text-link" href="/forgot-password">Forgot password</Link></div></>}
 {page==='pay-order'&&<><h1>Pay for your iNova Mobile order</h1><p>Review your order total before continuing to Payfast. <Link className="text-link" href="/login?next=pay-order">Sign in with the same email used for this order.</Link></p>{status&&<p role="status">{status}</p>}{token&&orders[0]?.order_status==='pending_payment'&&<button className="button primary" onClick={async()=>{try{handOff(await request('resume-payment',{token}));}catch(error){setStatus((error as Error).message);}}}>Pay securely with Payfast</button>}</>}
 {page==='track'&&<><h1>Track your order</h1><p><Link className="text-link" href="/orders">Sign in to view your orders</Link> or use your private tracking key while signed in.</p><FormBox action="track" fields={[['token','Private tracking key','text']]} label="Track order" onDone={result=>setOrders([result.order as unknown as Order])}/></>}
 {page==='account'||page==='orders'?<><h1>{page==='account'?'My account':'Order history'}</h1>{account?<><p>{account.full_name||account.email}</p><nav className="buttons account-links" aria-label="My account"><Link className="text-link" href="/track">Track orders</Link><Link className="text-link" href="/help">Help Centre</Link><Link className="text-link" href="/forgot-password">Change password</Link>{page==='account'&&<a className="text-link" href="#address-book">Address book</a>}<Link className="text-link" href="/orders">Order history</Link><Link className="text-link" href="/wishlist">Wishlist</Link><button className="button outline" onClick={async()=>{try{await request('logout');router.push('/login');}catch(error){setStatus((error as Error).message);}}}>Sign out</button></nav>{page==='account'&&<><details><summary>Update personal information</summary><FormBox action="profile" fields={[['name','Full name','text'],['phone','Phone number','tel']]} label="Update profile"/></details><section id="address-book"><h2>Delivery addresses</h2>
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
 {orders.map(order=><article className="panel" key={order.order_reference}><h3>{order.order_reference}</h3>{order.created_at&&<p><time dateTime={order.created_at}>{new Date(order.created_at).toLocaleDateString('en-ZA')}</time></p>}<OrderTimeline order={order}/><p>Payment and order status · {order.order_status.replaceAll('_',' ')}<br/>Fulfilment · {order.fulfilment_status.replaceAll('_',' ')}<br/>Total · {money(Number(order.total_amount))}</p>{order.payment_provider==='payfast_sandbox'&&<p className="notice">Payfast sandbox transaction</p>}
 {order.tracking_number&&<p>Courier tracking · {order.tracking_number}</p>}
 {order.collection_address&&<p>Collection address · {order.collection_address}</p>}
 {order.payments?.filter(payment=>['confirmed','refunded'].includes(payment.payment_status)).map(payment=><details key={payment.transaction_reference}><summary>Payment receipt</summary><button className="button outline" onClick={()=>downloadReceipt(order.order_reference,payment)}>Download receipt</button><p>{money(Number(payment.amount))} · {payment.payment_status}<br/>Payfast reference {payment.transaction_reference}<br/>{new Date(payment.paid_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</p></details>)}
 {order.items?.map(item=><details key={item.item_id}><summary>{item.product_name_snapshot}</summary>{['delivered','collected'].includes(order.fulfilment_status)&&<><FormBox action="review" fields={[['rating','Rating (1 to 5)','number'],['comment','Review','text']]} extra={{item:item.item_id}} label="Submit review"/><FormBox action="return" fields={[['reason','Return reason','text']]} extra={{item:item.item_id}} label="Request a return"/></>}</details>)}</article>)}
 {page.startsWith('payment-')&&<><CheckoutProgress step={5}/><h1>{{'payment-confirmation':'Payment status','payment-cancelled':'Payment cancelled','payment-failed':'Payment unsuccessful'}[page]}</h1>
 <p>{demoRef&&page==='payment-confirmation'?'Development simulation completed. Reference '+demoRef+'. No payment was collected.':page==='payment-confirmation'?'Payfast is verifying your payment. Use your private tracking key to check the latest status.':'You can return to your bag or use your private tracking key to check your order.'}</p>
 {token&&<div className="panel"><strong>Private tracking key</strong><p style={{overflowWrap:'anywhere'}}>{token}</p><Link className="text-link" href="/track">Track this order</Link></div>}<Link className="button outline" href="/cart">Back to shopping bag</Link></>}
 </section>;
}
