import {NextResponse} from 'next/server';
import {auth} from '@/lib/server';
export async function GET(request:Request){
 const url=new URL(request.url);
 const code=url.searchParams.get('code');
 const client=await auth();
 const site=process.env.NEXT_PUBLIC_SITE_URL||process.env.RENDER_EXTERNAL_URL||url.origin;
 const next=url.searchParams.get('next');
 if(code&&client){
  const {error}=await client.auth.exchangeCodeForSession(code);
  if(!error)return NextResponse.redirect(new URL(next==='checkout'?'/checkout':next==='pay-order'?'/pay-order':next==='reset-password'?'/reset-password':'/account',site));
 }
 return NextResponse.redirect(new URL(next==='checkout'||next==='pay-order'?'/login?next='+next:'/login',site));
}
