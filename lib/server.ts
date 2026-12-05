import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {demoCatalogue,demoMode,priceGuideCatalogue,type Device} from './catalog';

export function database(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 return url && key ? createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}) : null;
}
export async function auth(writeCookies=true){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url || !key) return null;
 const jar=await cookies();
 return createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll(values){
  if(writeCookies)for(const {name,value,options} of values)jar.set(name,value,options);
 }}});
}
export async function currentUser(writeCookies=true){
 const client=await auth(writeCookies);
 return client ? (await client.auth.getUser()).data.user : null;
}
export async function adminUser(writeCookies=true){
 const user=await currentUser(writeCookies);
 if(!user?.email_confirmed_at) return null;
 const {data}=await database()?.from('profiles').select('role').eq('user_id',user.id).maybeSingle() ?? {};
 return data?.role==='admin' ? user : null;
}
export async function getStore(){
 if(demoMode) return {products:demoCatalogue,demo:true,connected:false,settings:{announcement:'',delivery_fee:null,collection_address:''}};
 const db=database();
 if(!db) return {products:priceGuideCatalogue,demo:false,priceGuide:true,connected:false,settings:{}};
 const now=new Date().toISOString();
 const signal=AbortSignal.timeout(4500);
 const [catalogue,settings,promotions]=await Promise.all([
  db.from('public_catalogue').select('*').abortSignal(signal),
  db.from('settings').select('value').eq('key','store').abortSignal(signal).maybeSingle(),
  db.from('promotions').select('promotion_name,discount_code,end_date').eq('is_active',true).eq('is_daily_deal',true).lte('start_date',now).gt('end_date',now).order('end_date').limit(10).abortSignal(signal)
 ]);
 if(catalogue.error || settings.error){
  console.warn('Store data unavailable', {catalogue:catalogue.error?.code,settings:settings.error?.code});
  return {products:priceGuideCatalogue,demo:false,priceGuide:true,connected:false,settings:settings.data?.value??{}};
 }
 const products=(catalogue.data??[]) as Device[];
 const priceGuide=products.length===0;
 return {products:priceGuide?priceGuideCatalogue:products,priceGuide,demo:false,connected:true,settings:settings.data?.value??{},deals:promotions.data??[]};
}
