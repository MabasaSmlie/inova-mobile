import {lookup} from 'node:dns/promises';
import {matchesSignature,parameterString,paymentConfig,signature} from '@/lib/payment';
import {database} from '@/lib/server';

export async function POST(request:Request){
 const config=paymentConfig();
 const db=database();
 if(!config||!db)return new Response('Unavailable',{status:503});
 if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return new Response('Invalid content',{status:415});
 const body=await request.text();
 if(body.length>16000)return new Response('Too large',{status:413});
 const fields=new URLSearchParams(body);
 if(new Set(fields.keys()).size!==[...fields].length)return new Response('Invalid fields',{status:400});
 const source=request.headers.get(config.ipHeader)?.trim();
 const reference=fields.get('m_payment_id')??'';
 const transaction=fields.get('pf_payment_id')??'';
 const amount=fields.get('amount_gross')??'';
 const status=fields.get('payment_status')??'';
 if(fields.get('merchant_id')!==config.merchant||!/^INO-[A-F0-9]{12}$/.test(reference)||!/^\d{1,32}$/.test(transaction)||!/^\d{1,12}\.\d{2}$/.test(amount)||!['COMPLETE','CANCELLED','FAILED'].includes(status)||!matchesSignature(fields.get('signature')??'',signature(fields,config.passphrase)))return new Response('Invalid notification',{status:400});
 try{
  const hosts=config.mode==='sandbox'?[config.host]:['www.payfast.co.za','w1w.payfast.co.za','w2w.payfast.co.za'];
  const lookups=await Promise.allSettled(hosts.map(host=>lookup(host,{all:true})));
  if(!source||!lookups.some(entry=>entry.status==='fulfilled'&&entry.value.some(ip=>ip.address===source)))return new Response('Source rejected',{status:403});
  const validation=await fetch('https://'+config.host+'/eng/query/validate',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:parameterString(fields),cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!validation.ok||(await validation.text()).trim()!=='VALID')return new Response('Validation failed',{status:502});
  const {error}=await db.rpc('confirm_payment',{p_reference:reference,p_transaction:transaction,p_amount:amount,p_status:status,p_provider:config.mode==='sandbox'?'payfast_sandbox':'payfast'});
  return error?new Response('Payment not processed',{status:409}):new Response('OK');
 }catch{return new Response('Retry later',{status:503});}
}
