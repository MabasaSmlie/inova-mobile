import {NextResponse as Response} from 'next/server';
import {randomBytes,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {auth,currentUser,database} from '@/lib/server';
import {demoCatalogue,demoMode} from '@/lib/catalog';
import {accountPassword,credentials,email,parseCheckout,phone,registration,savedAddress} from '@/lib/validation';
import {paymentConfig,hostedCheckout,trackingHash} from '@/lib/payment';
import {allowRequest,isCrossOrigin} from '@/lib/request-security';
type Props={params:Promise<{action:string}>};
const actions=new Set(['quote','checkout','demo-quote','demo-checkout','newsletter','resume-payment','track','login','owner-login','register','forgot-password','reset-password','account','marketing-preference','profile','address','remove-address','default-address','review','return','lists','list-change','logout']);
const json=Response.json;
const error=(message:string,status=400)=>json({error:message},{status});
const selectOrder='order_reference,order_status,fulfilment_status,tracking_number,total_amount,delivery_method,payment_provider,created_at';
const trackingSelect='order_reference,order_status,fulfilment_status,tracking_number,total_amount,delivery_method,payment_provider,created_at,history:order_status_history(status,occurred_at)';
export async function POST(request:Request,{params}:Props){
 const {action}=await params;
 if(!actions.has(action))return error('Unknown action.',404);
 if(isCrossOrigin(request))return error('Request origin rejected.',403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return error('JSON required.',415);
 const raw=await request.text();
 if(raw.length>16000)return error('Request too large.',413);
 const db=database();
 try{
  const body=JSON.parse(raw);
  const adminUsername=process.env.INOVA_ADMIN_USERNAME||'MoronsJitas';
  const subject=action==='owner-login'?adminUsername:typeof body?.email==='string'&&body.email.length<255?body.email:undefined;
  if(!await allowRequest(request,action,subject))
   return error('Too many requests. Try again shortly.',429);
  if(action==='demo-quote'||action==='demo-checkout'){
    if(!demoMode)return error('Unknown action.',404);
    const order=parseCheckout(body);
    const items=order.ids.map(id=>demoCatalogue.find(p=>p.id===id));
    if(items.some(p=>!p?.available))return error('A device is no longer available.',409);
    if(order.code)return error('No promotion codes are configured in development.');
    const subtotal=items.reduce((sum,p)=>sum+(p?.price??0),0);
    return json(action==='demo-quote'?{subtotal,discount:0,fee:0,total:subtotal}:{simulated:true,total:subtotal,reference:'DEMO-'+randomUUID().slice(0,8).toUpperCase()});
  }
  const privateOrderAction=['quote','checkout','resume-payment','track'].includes(action);
  const orderUser=privateOrderAction?await currentUser():null;
  if(privateOrderAction&&!orderUser)return error('Please log in or create an iNova Mobile account to complete your purchase.',401);
  if(orderUser&&!orderUser.email_confirmed_at)return error('Verify your email address before continuing.',403);
  if(action==='quote'||action==='checkout'){
   const user=orderUser;
   if(!user?.email_confirmed_at)return error('Verify your email address before continuing.',403);
   const order=parseCheckout(body);
   const config=paymentConfig();
   if(!db||(!config&&action==='checkout'))return error('Online checkout is currently unavailable.',503);
   if(order.ids.some(id=>!z.uuid().safeParse(id).success))return error('Invalid device selection.');
   const token=randomBytes(32).toString('base64url');
   const {data,error:failure}=await db.rpc('checkout_devices',{p_ids:order.ids,p_customer:order,p_user:user.id,p_token:trackingHash(token),p_reserve:action==='checkout',p_provider:config?.mode==='sandbox'?'payfast_sandbox':'payfast',p_expected:action==='checkout'?z.number().positive().parse(body.expected):null,p_source:'website'});
   if(failure){const allowed=['Device unavailable','Fulfilment unavailable','Invalid promotion','Invalid order total','Review the updated order total'];return error(allowed.includes(failure.message)?failure.message:'Could not create the order. Please try again.',409);}
   if(action==='quote'||!config)return json(data);
   return json({token,reference:data.reference,total:data.total});
  }
  if(!db)return error(['login','register','forgot-password'].includes(action)?'Customer accounts are temporarily unavailable. Please try again later.':'This service is awaiting configuration.',503);
  if(action==='newsletter'){
   const parsed=email.parse(body.email).toLowerCase();
   const {error:failure}=await db.from('newsletter_subscriptions').upsert({email:parsed},{onConflict:'email',ignoreDuplicates:true});
   return failure?error('Subscription could not be saved.',500):json({message:'Subscription saved.'});
  }
  if(action==='resume-payment'){
   const user=orderUser;
   if(!user?.email_confirmed_at||!user.email)return error('Sign in with a verified account to pay.',401);
   const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/).parse(body.token);
   const config=paymentConfig();
   if(!config)return error('Online checkout is currently unavailable.',503);
   const provider=config.mode==='sandbox'?'payfast_sandbox':'payfast';
   const {data:order}=await db.from('orders').select('order_reference,customer_name,customer_email,total_amount,order_source,user_id')
    .eq('tracking_token_hash',trackingHash(token)).eq('order_status','pending_payment').eq('payment_provider',provider)
    .gt('created_at',new Date(Date.now()-30*60*1000).toISOString()).maybeSingle();
   const ownsOrder=order?.user_id===user.id||(order?.order_source==='whatsapp'&&order.customer_email.toLowerCase()===user.email.toLowerCase());
   if(!order||!ownsOrder)return error('The payment link is unavailable or has expired.',404);
   return json({token,...hostedCheckout(config,{reference:order.order_reference,total:Number(order.total_amount),name:order.customer_name,email:order.customer_email})});
  }
  if(action==='track'){
   const user=orderUser;
   if(!user?.email_confirmed_at)return error('Sign in with a verified account to track orders.',401);
   const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/).parse(body.token);
   const tracking=db.from('orders').select(trackingSelect).eq('tracking_token_hash',trackingHash(token));
   const {data:website}=await tracking.eq('user_id',user.id).maybeSingle();
   const {data:assisted}=!website&&user.email?await db.from('orders').select(trackingSelect).eq('tracking_token_hash',trackingHash(token))
    .eq('order_source','whatsapp').eq('customer_email',user.email.toLowerCase()).maybeSingle():{data:null};
   const data=website??assisted;
   if(!data)return error('Order not found.',404);
   const {data:store}=data.delivery_method==='collection'&&data.fulfilment_status==='ready_for_collection'&&data.payment_provider==='payfast'
    ?await db.from('settings').select('value').eq('key','store').single():{data:null};
   return json({order:{...data,collection_address:store?.value?.collection_address}});
  }
  const client=await auth();
  if(!client)return error('Customer accounts are temporarily unavailable. Please try again later.',503);
  const origin=process.env.NEXT_PUBLIC_SITE_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:3000';
  if(action==='owner-login'){
   const adminEmail=process.env.INOVA_ADMIN_EMAIL;
   if(!adminEmail)return error('Administrator sign-in is awaiting configuration.',503);
   if(body.username!==adminUsername)return error('Invalid administrator username or password.',401);
   const {data,error:failure}=await client.auth.signInWithPassword(credentials.parse({email:adminEmail,password:body.password}));
   if(failure||!data.user)return error('Invalid administrator username or password.',401);
   const {data:profile}=await db.from('profiles').select('role').eq('user_id',data.user.id).maybeSingle();
   if(profile?.role!=='admin'){
    await client.auth.signOut({scope:'local'});
    return error('Administrator access is required.',403);
   }
   return json({message:'Signed in.'});
  }
  if(action==='login'){
   const {error:failure}=await client.auth.signInWithPassword(credentials.parse(body));
   return failure?error('Invalid email, password or unverified account.',401):json({message:'Signed in.'});
  }
  if(action==='register'){
   const input=registration.safeParse(body);
   if(!input.success)return error(input.error.issues[0]?.message??'Check your registration details.');
   const account=input.data;
   const callback=new URL('/auth/callback',origin);
   if(body.next==='checkout'||body.next==='pay-order')callback.searchParams.set('next',body.next);
   const {data,error:failure}=await client.auth.signUp({email:account.email,password:account.password,options:{data:{full_name:account.firstName+' '+account.lastName,phone_number:account.phone,store_terms:true,store_privacy:true},emailRedirectTo:callback.href}});
   if(failure)return error('Registration is temporarily unavailable.');
   if(data.session)return json({message:'Account created.',signedIn:'yes'});
   return json({message:'Check your email to verify your account.'});
  }
  if(action==='forgot-password'){
   const {error:failure}=await client.auth.resetPasswordForEmail(email.parse(body.email),{redirectTo:new URL('/auth/callback?next=reset-password',origin).href});
   return failure?error('Password reset is temporarily unavailable.'):json({message:'If the address is registered, you will receive a reset link.'});
  }
  const user=await currentUser();
  if(!user)return error('Sign in to use this feature.',401);
  if(action==='lists'){
   const lists=z.object({cart:z.array(z.uuid()).max(100),saved:z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(100)}).parse(body);
   const {data,error:failure}=await db.rpc('merge_customer_lists',{p_user:user.id,p_cart:lists.cart,p_wishlist:lists.saved});
   return failure?error('Could not sync shopping lists.',503):json(data);
  }
  if(action==='list-change'){
   const change=z.object({list:z.enum(['cart','wishlist']),key:z.string().regex(/^[a-z0-9-]{1,80}$/),add:z.boolean()}).parse(body);
   if(change.list==='cart')z.uuid().parse(change.key);
   const {error:failure}=await db.rpc('change_customer_list',{p_user:user.id,p_list:change.list,p_key:change.key,p_add:change.add});
   return failure?error('Could not update your list.',409):json({message:'Updated.'});
  }
  if(action==='logout'){
   await client.auth.signOut();return json({message:'Signed out.'});
  }
  if(action==='reset-password'){
   const {error:failure}=await client.auth.updateUser({password:accountPassword.parse(body.password)});
   return failure?error('Could not update password.'):json({message:'Password updated.'});
  }
  if(action==='marketing-preference'){
   if(!user.email_confirmed_at||!user.email)return error('Verify your email address first.',403);
   const subscribed=z.boolean().parse(body.subscribed);
   const emailAddress=user.email.toLowerCase();
   const subscriptions=db.from('newsletter_subscriptions');
   const result=subscribed?await subscriptions.upsert({email:emailAddress},{onConflict:'email',ignoreDuplicates:true}):await subscriptions.delete().eq('email',emailAddress);
   return result.error?error('Could not save your preference.',503):json({message:'Preference saved.',subscribed});
  }
  if(action==='account'){
   const [profile,orders,addresses,notifications,reviews,returns,marketing]=await Promise.all([db.from('profiles').select('full_name,email,phone_number').eq('user_id',user.id).single(),db.from('orders').select(selectOrder+',items:order_items(item_id,product_name_snapshot,unit_price),payments(transaction_reference,amount,paid_at,payment_status),history:order_status_history(status,occurred_at)').eq('user_id',user.id).order('created_at',{ascending:false}),db.from('addresses').select('address_id,street,suburb,city,province,postal,recipient_name,recipient_phone,unit,delivery_instructions,is_default').eq('user_id',user.id).order('address_id'),
    db.from('notifications').select('notification_id,title,message,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(25),
    db.from('reviews').select('review_id,rating,comment,moderation_status,products(model_name)').eq('user_id',user.id).order('created_at',{ascending:false}).limit(25),
    db.from('returns').select('return_id,reason,return_status,refund_amount,orders!inner(order_reference,user_id)').eq('orders.user_id',user.id).order('created_at',{ascending:false}).limit(25),
    user.email?db.from('newsletter_subscriptions').select('email').eq('email',user.email.toLowerCase()).maybeSingle():Promise.resolve({data:null,error:null})
   ]);
   if([profile,orders,addresses,notifications,reviews,returns,marketing].some(result=>result.error))return error('Account information is temporarily unavailable.',503);
   return json({profile:profile.data,orders:orders.data,addresses:addresses.data,notifications:notifications.data,reviews:reviews.data,returns:returns.data,marketing:Boolean(marketing.data)});
  }
  if(action==='profile'){
   const {error:failure}=await db.from('profiles').update({full_name:z.string().trim().min(1).max(120).parse(body.name),phone_number:phone.parse(body.phone)}).eq('user_id',user.id);
   return failure?error('Could not update profile.'):json({message:'Profile updated.'});
  }
  if(action==='default-address'){
   const {data,error:failure}=await db.rpc('set_default_address',{p_user:user.id,p_address:z.uuid().parse(body.id)});
   if(failure)return error('Could not set the default address.',503);
   return data?json({message:'Default address updated.'}):error('Address not found.',404);
  }
  if(action==='address'||action==='remove-address'){
   const id=body.id===undefined&&action==='address'?null:z.uuid().parse(body.id);
   const addresses=db.from('addresses');
   if(action==='remove-address'){
    const {data,error:failure}=await addresses.delete().eq('address_id',id).eq('user_id',user.id).select('address_id').maybeSingle();
    if(failure)return error('Could not remove address.',503);
    return data?json({message:'Address removed.'}):error('Address not found.',404);
   }
   const values=savedAddress.parse(body);
   const {data,error:failure}=id
    ?await addresses.update(values).eq('address_id',id).eq('user_id',user.id).select('address_id').maybeSingle()
    :await addresses.insert({...values,user_id:user.id}).select('address_id').single();
   if(failure)return error('Could not save address.',503);
   return data?json({message:'Address saved.'}):error('Address not found.',404);
  }
  if(action==='review'||action==='return'){
   if(!user.email_confirmed_at)return error('Verify your email address first.',403);
   const item=z.uuid().parse(body.item);
   const {data}=await db.from('order_items').select('item_id,order_id,product_id,orders!inner(user_id,order_status,fulfilment_status)').eq('item_id',item).eq('orders.user_id',user.id).eq('orders.order_status','payment_confirmed').in('orders.fulfilment_status',['delivered','collected']).maybeSingle();
   if(!data)return error('This item is not eligible.',403);
   const update=action==='review'
     ?await db.from('reviews').insert({user_id:user.id,product_id:data.product_id,order_item_id:item,rating:z.coerce.number().int().min(1).max(5).parse(body.rating),comment:z.string().trim().min(1).max(2000).parse(body.comment)})
     :await db.from('returns').insert({order_id:data.order_id,order_item_id:item,reason:z.string().trim().min(1).max(2000).parse(body.reason)});
   return update.error?error('Could not submit. This item may already have a request.'):json({message:action==='review'?'Review submitted for moderation.':'Return request submitted.'});
  }
  return error('Unknown action.',404);
 }catch(cause){
  if(cause instanceof z.ZodError||cause instanceof SyntaxError)return error('Check your form details and try again.');
  return error('The service is temporarily unavailable.',503);
 }
}
