import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';

export async function proxy(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 let response=NextResponse.next({request});
 if(!url||!key)return response;

 const client=createServerClient(url,key,{cookies:{
  getAll:()=>request.cookies.getAll(),
  setAll(updates){
   for(const {name,value} of updates)request.cookies.set(name,value);
   const next=NextResponse.next({request});
   for(const cookie of response.cookies.getAll())next.cookies.set(cookie);
   for(const {name,value,options} of updates)next.cookies.set(name,value,options);
   next.headers.set('Cache-Control','private, no-store');
   response=next;
  }
 }});
 await client.auth.getUser();
 return response;
}

export const config={matcher:['/cart','/checkout','/admin/:path*']};
