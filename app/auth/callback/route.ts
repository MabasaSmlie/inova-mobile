import {NextRequest,NextResponse} from 'next/server';
import {auth} from '@/lib/server';
import {checkoutDeviceId} from '@/lib/validation';
export async function GET(request:NextRequest){
 const url=new URL(request.url);
 const code=url.searchParams.get('code');
 const client=await auth();
 const site=process.env.NEXT_PUBLIC_SITE_URL||process.env.RENDER_EXTERNAL_URL||url.origin;
 const next=url.searchParams.get('next');
 const device=checkoutDeviceId.safeParse(request.cookies.get('inova-checkout-device')?.value);
 const target=new URL(next==='checkout'?'/checkout':next==='pay-order'?'/pay-order':next==='reset-password'?'/reset-password':'/account',site);
 if(next==='checkout'&&device.success)target.searchParams.set('device',device.data);
 if(code&&client){
  const {error}=await client.auth.exchangeCodeForSession(code);
  if(!error){
   const response=NextResponse.redirect(target);
   response.cookies.set('inova-checkout-device','',{path:'/auth/callback',maxAge:0});
   return response;
  }
 }
 const login=new URL('/login',site);
 if(next==='checkout'||next==='pay-order')login.searchParams.set('next',next);
 if(next==='checkout'&&device.success)login.searchParams.set('device',device.data);
 return NextResponse.redirect(login);
}
