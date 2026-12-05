import {createHash, timingSafeEqual} from 'node:crypto';

export function payfastEncode(value:string){
 return encodeURIComponent(value).replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g,'+');
}
export function parameterString(fields:Iterable<readonly [string,string]>){
 return [...fields].filter(([key,value])=>key!=='signature'&&value!=='').map(([key,value])=>key+'='+payfastEncode(value.trim())).join('&');
}
export function signature(fields:Iterable<readonly [string,string]>,passphrase:string){
 return createHash('md5').update(parameterString(fields)+'&passphrase='+payfastEncode(passphrase.trim())).digest('hex');
}
export function matchesSignature(received:string,expected:string){
 return /^[a-f0-9]{32}$/i.test(received)&&timingSafeEqual(Buffer.from(received,'hex'),Buffer.from(expected,'hex'));
}
export function paymentConfig(){
 const mode=process.env.PAYFAST_MODE;
 const merchant=process.env.PAYFAST_MERCHANT_ID;
 const key=process.env.PAYFAST_MERCHANT_KEY;
 const passphrase=process.env.PAYFAST_PASSPHRASE;
 const origin=process.env.NEXT_PUBLIC_SITE_URL;
 const ipHeader=process.env.PAYFAST_TRUSTED_IP_HEADER;
 if(!merchant||!key||!passphrase||!origin||!ipHeader||!origin.startsWith('https://'))return null;
 if(mode!=='sandbox'&&(mode!=='live'||process.env.PAYFAST_LIVE_ENABLED!=='true'))return null;
 const host=mode==='live'?'www.payfast.co.za':'sandbox.payfast.co.za';
 return {mode,merchant,key,passphrase,origin:new URL(origin).origin,host,ipHeader};
}
export function trackingHash(token:string){
 return createHash('sha256').update(token).digest('hex');
}

export function hostedCheckout(config:NonNullable<ReturnType<typeof paymentConfig>>,order:{reference:string;total:number;name:string;email:string}){
 const fields={
  merchant_id:config.merchant,merchant_key:config.key,
  return_url:config.origin+'/payment-confirmation?order='+encodeURIComponent(order.reference),
  cancel_url:config.origin+'/payment-cancelled?order='+encodeURIComponent(order.reference),
  notify_url:config.origin+'/api/payfast/notify',name_first:order.name,email_address:order.email,
  m_payment_id:order.reference,amount:order.total.toFixed(2),item_name:'iNova Mobile '+order.reference
 };
 return {endpoint:'https://'+config.host+'/eng/process',fields:{...fields,signature:signature(Object.entries(fields),config.passphrase)}};
}
