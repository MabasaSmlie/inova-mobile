import type {Metadata} from 'next';
import {notFound,redirect} from 'next/navigation';
import {currentUser,getStore} from '@/lib/server';
import Store from '@/components/store';
import {checkoutDeviceId} from '@/lib/validation';
import {shoppingDepartments} from '@/lib/catalog';
import {paymentConfig} from '@/lib/payment';
export const dynamic='force-dynamic';
const pages=['shop','brand-new','pre-owned','offers','daily-deals','new-arrivals','help','compare','wishlist','cart','checkout','payment-confirmation','payment-cancelled','payment-failed','pay-order','track','login','register','forgot-password','reset-password','account','orders','about','contact','faq','privacy','terms','returns','warranty'];
type Props={params:Promise<{path?:string[]}>;searchParams:Promise<{device?:string|string[];review?:string|string[]}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const [page,slug]=(await params).path ?? [];
 if(page==='product' && slug) return {title:slug.replaceAll('-',' ').replace('iphone','iPhone')};
 if(!page) return {};
 return {title:page.replaceAll('-',' ').replace(/^./,letter=>letter.toUpperCase()),
 robots:['cart','checkout','account','orders','track','pay-order','wishlist','login','reset-password','payment-confirmation'].includes(page)?{index:false,follow:false}:undefined};
}
export default async function Page({params,searchParams}:Props){
 const path=(await params).path ?? [];
 const [page='home',slug]=path;
 if(page==='pay-order'&&path.length===1)redirect('/orders');
 if(page==='checkout'&&path.length===1&&(await searchParams).review!=='stock'&&!(await currentUser(false))?.email_confirmed_at){
  const device=checkoutDeviceId.safeParse((await searchParams).device);
  redirect('/login?next=checkout'+(device.success?'&device='+device.data:''));
 }
 if(page==='demo-checkout'&&path.length===1)redirect('/checkout');
 const cartSignedIn=page==='cart'&&Boolean((await currentUser(false))?.email_confirmed_at);
 const store=await getStore();
 if(page==='product' ? path.length!==2 || !store.products.some(product=>product.slug===slug) : path.length>1 || (page!=='home' && !pages.includes(page) && !Object.hasOwn(shoppingDepartments,page))) notFound();
 const product=!store.demo && page==='product' ? store.products.find(device=>device.slug===slug&&device.available):undefined;
 const base=process.env.NEXT_PUBLIC_SITE_URL;
 const details=product&&base?{
  '@context':'https://schema.org','@type':'Product',name:product.model,
  image:product.image,description:product.description,
  offers:{'@type':'Offer',url:new URL('/product/'+product.slug,base).href,priceCurrency:'ZAR',
   price:product.price,availability:'https://schema.org/InStock',
   itemCondition:product.condition==='Brand-new'?'https://schema.org/NewCondition':'https://schema.org/UsedCondition'}
 }:null;
 return <>{details&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(details).replace(/</g,'\\u003c')}}/>}<Store page={page} slug={slug} {...store} cartSignedIn={cartSignedIn} paymentAvailable={page==='checkout'&&Boolean(paymentConfig())}/></>;
}
