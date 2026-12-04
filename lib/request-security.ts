import 'server-only';
import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {database} from './server';

export function isCrossOrigin(request:Request){
 const fetchSite=request.headers.get('sec-fetch-site');
 if(fetchSite==='cross-site')return true;
 if(fetchSite==='same-origin')return false;
 const origin=request.headers.get('origin');
 if(!origin)return false;
 const site=process.env.NEXT_PUBLIC_SITE_URL;
 if(site&&origin===new URL(site).origin)return false;
 const target=new URL(request.url);
 return origin!==target.origin&&origin!==target.protocol+'//'+request.headers.get('host');
}
export async function allowRequest(request:Request,scope:string,subject?:string){
 const db=database();
 const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!db||!secret)return true;
 const header=process.env.INOVA_TRUSTED_IP_HEADER;
 const ip=header?request.headers.get(header)?.trim():undefined;
 const buckets:string[]=[];
 if(ip&&isIP(ip))buckets.push('ip:'+ip);
 if(subject)buckets.push('subject:'+subject.trim().toLowerCase());
 const results=await Promise.all(buckets.map(bucket=>db.rpc('take_request',{
  p_scope:scope,
  p_bucket:createHmac('sha256',secret).update(bucket).digest('hex'),
  p_limit:(scope==='login'||scope==='owner-login')?(bucket.startsWith('ip:')?25:8):scope==='checkout'?12:40
 })));
 return results.every(result=>!result.error&&result.data===true);
}
