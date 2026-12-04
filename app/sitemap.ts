import type {MetadataRoute} from 'next';
import {getStore} from '@/lib/server';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base=process.env.NEXT_PUBLIC_SITE_URL;
 if(!base)return [];
 const {products,demo}=await getStore();
 return ['','shop','brand-new','pre-owned','offers','compare','about','contact','faq',...(demo?[]:[...new Set(products.map(p=>'product/'+p.slug))])].map(path=>({url:new URL('/'+path,base).href}));
}