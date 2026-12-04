'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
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
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage('');
  try{const result=await request(action,{...Object.fromEntries(new FormData(e.currentTarget)),...extra});setMessage(result.message??'Saved.');onDone?.(result);}
  catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 return <form onSubmit={submit}>{fields.map(([name,title,type])=><label key={name}>{title}<input name={name} type={type} defaultValue={values[name]} required minLength={type==='password'?8:undefined}/></label>)}<button className="button primary" disabled={busy}>{busy?'Working…':label}</button>{message&&<p role="status" className="form-status">{message}</p>}</form>;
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
const address:Fields=[['street','Street address','text'],['suburb','Suburb','text'],['city','City','text'],['province','Province','text'],['postal','Postal code','text']];
const contact:Fields=[['name','Full name','text'],['email','Email address','email'],['phone','Phone number','tel']];
export function Checkout({ids,subtotal,settings,demo,clear}:{ids:string[];subtotal:number;settings:{delivery_fee?:number|null;collection_address?:string};demo:boolean;clear:()=>void}){
 const [method,setMethod]=useState(demo||settings.collection_address?'collection':'delivery');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [pending,setPending]=useState<{reference:string;total:number;payment?:PaymentHandoff}|null>(null);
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
   setPending({reference:result.reference,total:Number(result.total),payment:result.simulated?undefined:result});
  }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 if(pending)return <section className="panel">
  <h2>{demo?'Demo order placed':'Order placed'}</h2>
  <p>Order reference <strong>{pending.reference}</strong></p>
  <p>Amount due <strong>{money(pending.total)}</strong></p>
  <p>{demo?'This payment is a simulation.':'Your order is awaiting payment. Continue to Payfast to pay securely.'}</p>
  <button className="button primary" onClick={()=>{
   if(pending.payment){handOff(pending.payment);return;}
   sessionStorage.setItem('inova-last-order',pending.reference);
   clear();
   router.push('/payment-confirmation?demo=1');
  }}>{demo?'Simulate payment':'Continue to Payfast'}</button>
 </section>;
 return <form className="panel" onSubmit={submit} onChange={()=>setQuote(null)}><h2>Order details</h2>
 {demo&&<p className="notice">Development simulation. No money will be collected or order fulfilled. Use test contact information.</p>}
 {contact.map(([name,title,type])=><label key={name}>{title}<input name={name} type={type} required/></label>)}
 <label>Fulfilment<select value={method} onChange={e=>setMethod(e.target.value)}><option value="collection">Collection</option><option value="delivery">Delivery</option></select></label>
 {method==='delivery'&&address.map(([name,title,type])=><label key={name}>{title}<input name={name} type={type} required/></label>)}
 {method==='collection'&&settings.collection_address&&<p>{settings.collection_address}</p>}
 <label>Discount code<input name="code" maxLength={40}/></label><label>Order notes<textarea name="notes" maxLength={500}/></label>
 <p>Subtotal {money(quote?.subtotal??subtotal)} · Delivery {money(quote?.fee??(method==='delivery'?settings.delivery_fee??0:0))}{quote?' · Discount '+money(quote.discount):''}</p>
 <p><strong>Total {money(quote?.total??(subtotal+(method==='delivery'?settings.delivery_fee??0:0)))}</strong></p>
 {!available&&<p className="notice">This fulfilment option is unavailable. Choose another option or contact iNova Mobile.</p>}
 <div className="buttons"><button value="quote" className="button outline" disabled={busy||!available}>Review total</button><button value="pay" className="button primary" disabled={busy||!available||!quote}>{demo?'Place demo order':'Place order'}</button></div>{message&&<p role="status" className="form-status">{message}</p>}</form>;
}
const forms:Record<string,{title:string;fields:Fields;label:string}>={
 login:{title:'Sign in',fields:[['email','Email address','email'],['password','Password','password']],label:'Sign in'},
 register:{title:'Create an account',fields:[['name','Full name','text'],['email','Email address','email'],['password','Password','password']],label:'Register'},
 'forgot-password':{title:'Forgot password',fields:[['email','Email address','email']],label:'Send reset link'},
 'reset-password':{title:'Set a new password',fields:[['password','New password','password']],label:'Update password'}
};
type SavedAddress={address_id:string;street:string;suburb:string;city:string;province:string;postal:string};
type Order={order_reference:string;order_status:string;fulfilment_status:string;tracking_number?:string;total_amount:number;delivery_method?:string;payment_provider?:string;collection_address?:string;payments?:{transaction_reference:string;amount:number;paid_at:string;payment_status:string}[];items?:{item_id:string;product_name_snapshot:string;product_id?:string}[]};
export function Customer({page,returnToCheckout}:{page:string;returnToCheckout:boolean}){
 const router=useRouter();
 const [orders,setOrders]=useState<Order[]>([]);
 const [savedAddresses,setSavedAddresses]=useState<SavedAddress[]>([]);
 const [status,setStatus]=useState('');
 const [token,setToken]=useState('');
 const [demoRef,setDemoRef]=useState('');
 const [account,setAccount]=useState<{email?:string;full_name?:string;phone_number?:string}|null>(null);
 useEffect(()=>{
  if(page==='account'||page==='orders'){
   request('account').then(result=>{setAccount(result.profile);setOrders(result.orders);setSavedAddresses(result.addresses);}).catch(error=>setStatus(error.message));
  }
  if(page==='pay-order'){
   const key=window.location.hash.slice(1);
   if(key)request('track',{token:key}).then(result=>{setOrders([result.order]);setToken(key);}).catch(error=>setStatus(error.message));
  }
  if(page==='payment-confirmation'||page==='payment-cancelled'){
   queueMicrotask(()=>{setDemoRef(sessionStorage.getItem('inova-last-order')??'');setToken(sessionStorage.getItem('inova-tracking')??'');});
  }
 },[page]);
 function refreshAddresses(){
  request('account').then(result=>setSavedAddresses(result.addresses)).catch(error=>setStatus(error.message));
 }
 const form=forms[page];
 const checkoutQuery=returnToCheckout?'?next=checkout':'';
 return <section className="wrap section narrow">
 {form&&<><h1>{form.title}</h1>{(page==='login'||page==='register')&&returnToCheckout&&<p>Sign in or create an account to continue to checkout.</p>}<FormBox action={page} fields={form.fields} label={form.label} extra={page==='register'&&returnToCheckout?{next:'checkout'}:{}} onDone={result=>{if(page==='login'||(page==='register'&&result.signedIn==='yes'))window.location.assign(returnToCheckout?'/checkout':'/account');else if(page==='reset-password')router.push('/account');}}/><div className="buttons form-status"><Link className="text-link" href={'/login'+checkoutQuery}>Sign in</Link><Link className="text-link" href={'/register'+checkoutQuery}>Create account</Link><Link className="text-link" href="/forgot-password">Forgot password</Link></div></>}
 {page==='pay-order'&&<><h1>Pay for your iNova Mobile order</h1><p>Review your order total before continuing to Payfast.</p>{status&&<p role="status">{status}</p>}{token&&orders[0]?.order_status==='pending_payment'&&<button className="button primary" onClick={async()=>{try{handOff(await request('resume-payment',{token}));}catch(error){setStatus((error as Error).message);}}}>Pay securely with Payfast</button>}</>}
 {page==='track'&&<><h1>Track your order</h1><FormBox action="track" fields={[['token','Private tracking key','text']]} label="Track order" onDone={result=>setOrders([result.order as unknown as Order])}/></>}
 {page==='account'||page==='orders'?<><h1>{page==='account'?'My account':'Order history'}</h1>{account?<><p>{account.full_name||account.email}</p><div className="buttons"><Link className="text-link" href="/orders">Order history</Link><Link className="text-link" href="/wishlist">Wishlist</Link><button className="button outline" onClick={async()=>{try{await request('logout');router.push('/login');}catch(error){setStatus((error as Error).message);}}}>Sign out</button></div>{page==='account'&&<><details><summary>Update personal information</summary><FormBox action="profile" fields={[['name','Full name','text'],['phone','Phone number','tel']]} label="Update profile"/></details><section><h2>Delivery addresses</h2>
 {savedAddresses.map(item=><details key={item.address_id}><summary>{item.street}, {item.city}</summary>
 <FormBox action="address" fields={address} values={item} extra={{id:item.address_id}} label="Update address" onDone={refreshAddresses}/>
 <FormBox action="remove-address" fields={[]} extra={{id:item.address_id}} label="Remove address" onDone={refreshAddresses}/>
 </details>)}
 <details><summary>Add delivery address</summary><FormBox action="address" fields={address} label="Save address" onDone={refreshAddresses}/></details>
 </section></>}</>:<Link className="button primary" href="/login">Sign in</Link>}{status&&<p role="status">{status}</p>}</>:null}
 {orders.map(order=><article className="panel" key={order.order_reference}><h3>{order.order_reference}</h3><p>Payment and order status · {order.order_status.replaceAll('_',' ')}<br/>Fulfilment · {order.fulfilment_status.replaceAll('_',' ')}<br/>Total · {money(Number(order.total_amount))}</p>{order.payment_provider==='payfast_sandbox'&&<p className="notice">Payfast sandbox transaction</p>}
 {order.tracking_number&&<p>Courier tracking · {order.tracking_number}</p>}
 {order.collection_address&&<p>Collection address · {order.collection_address}</p>}
 {order.payments?.filter(payment=>['confirmed','refunded'].includes(payment.payment_status)).map(payment=><details key={payment.transaction_reference}><summary>Payment receipt</summary><p>{money(Number(payment.amount))} · {payment.payment_status}<br/>Payfast reference {payment.transaction_reference}<br/>{new Date(payment.paid_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</p></details>)}
 {order.items?.map(item=><details key={item.item_id}><summary>{item.product_name_snapshot}</summary>{['delivered','collected'].includes(order.fulfilment_status)&&<><FormBox action="review" fields={[['rating','Rating (1 to 5)','number'],['comment','Review','text']]} extra={{item:item.item_id}} label="Submit review"/><FormBox action="return" fields={[['reason','Return reason','text']]} extra={{item:item.item_id}} label="Request a return"/></>}</details>)}</article>)}
 {page.startsWith('payment-')&&<><h1>{{'payment-confirmation':'Payment status','payment-cancelled':'Payment cancelled','payment-failed':'Payment unsuccessful'}[page]}</h1>
 <p>{demoRef&&page==='payment-confirmation'?'Development simulation completed. Reference '+demoRef+'. No payment was collected.':page==='payment-confirmation'?'Payfast is verifying your payment. Use your private tracking key to check the latest status.':'You can return to your bag or use your private tracking key to check your order.'}</p>
 {token&&<div className="panel"><strong>Private tracking key</strong><p style={{overflowWrap:'anywhere'}}>{token}</p><Link className="text-link" href="/track">Track this order</Link></div>}<Link className="button outline" href="/cart">Back to shopping bag</Link></>}
 </section>;
}
