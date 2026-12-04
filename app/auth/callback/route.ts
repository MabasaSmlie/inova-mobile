import {NextResponse} from 'next/server';
import {auth} from '@/lib/server';
export async function GET(request:Request){
 const url=new URL(request.url);
 const code=url.searchParams.get('code');
 const client=await auth();
 const site=process.env.NEXT_PUBLIC_SITE_URL||url.origin;
 if(code&&client){
  const {error}=await client.auth.exchangeCodeForSession(code);
  if(!error)return NextResponse.redirect(new URL(url.searchParams.get('next')==='reset-password'?'/reset-password':'/account',site));
 }
 return NextResponse.redirect(new URL('/login',site));
}
