import {createHash,timingSafeEqual} from 'node:crypto';
import {database} from '@/lib/server';
export const maxDuration=60;
const digest=(text:string)=>createHash('sha256').update(text).digest();

export async function POST(request:Request){
 const secret=process.env.INOVA_EMAIL_DISPATCH_SECRET;
 const presented=request.headers.get('authorization')??'';
 if(!secret||!timingSafeEqual(digest(presented),digest('Bearer '+secret)))return new Response('Forbidden',{status:403});
 const key=process.env.INOVA_RESEND_API_KEY;
 const sender=process.env.INOVA_EMAIL_FROM;
 const admin=process.env.INOVA_ORDER_EMAIL;
 const db=database();
 if(!db)return new Response('Database unavailable',{status:503});
 const {data:expired,error:deadlineError}=await db.rpc('maintain_order_deadlines');
 if(deadlineError)return new Response('Order maintenance unavailable',{status:503});
 if(!key||!sender)return Response.json({expired,emailAvailable:false});
 const {data:rows,error}=await db.rpc('claim_order_emails',{p_admin_enabled:!!admin});
 if(error)return new Response('Queue unavailable',{status:503});
 let sent=0;
 for(const row of rows??[]){
  const recipient=row.recipient??admin;
  if(!recipient)continue;
  try{
   const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'inova-order/'+row.event_id},
    body:JSON.stringify({from:sender,to:[recipient],subject:row.subject,text:row.body}),signal:AbortSignal.timeout(8000)
   });
   if(!response.ok)continue;
   const result=await response.json();
   const marked=await db.from('email_outbox').update({sent_at:new Date().toISOString(),provider_id:result.id}).eq('event_id',row.event_id);
   if(!marked.error)sent++;
  }catch{ /* The lease expires and the next dispatch retries the same event. */ }
 }
 return Response.json({expired,emailAvailable:true,sent,claimed:rows?.length??0});
}
