import {z} from 'zod';
const text=(max:number)=>z.string().trim().min(1).max(max);
export const email=z.email().max(254);
export const phone=z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/);
export const address=z.object({street:text(160),suburb:text(100),city:text(100),province:text(80),postal:z.string().regex(/^\d{4}$/)});
export const credentials=z.object({email,password:z.string().min(8).max(128)});
export const checkout=z.object({ids:z.array(text(80)).min(1).max(10).refine(ids=>new Set(ids).size===ids.length),name:text(120),email,phone,method:z.enum(['delivery','collection']),code:z.string().trim().max(40).optional(),notes:z.string().trim().max(500).optional()});
export function parseCheckout(body:unknown){
 const order=checkout.parse(body);
 return {...order,address:order.method==='delivery'?address.parse(body):null};
}
