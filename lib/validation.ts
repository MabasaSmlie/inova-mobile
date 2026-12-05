import {z} from 'zod';
const text=(max:number)=>z.string().trim().min(1).max(max);
export const email=z.email().max(254);
export const phone=z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/);
export const provinces=['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','North West','Northern Cape','Western Cape'] as const;
export const address=z.object({street:text(160),suburb:text(100),city:text(100),province:z.enum(provinces),postal:z.string().regex(/^\d{4}$/),unit:z.string().trim().max(100).optional(),delivery_instructions:z.string().trim().max(500).optional()});
export const credentials=z.object({email,password:z.string().min(8).max(128)});
export const checkoutDeviceId=z.string().regex(/^[a-z0-9-]{1,80}$/i);
export const savedAddress=address.extend({recipient_name:text(120),recipient_phone:phone,unit:z.string().trim().max(100),delivery_instructions:z.string().trim().max(500),province:z.enum(provinces)});
export const accountPassword=z.string().min(12,'Use at least 12 characters.').max(128).regex(/[A-Za-z]/,'Include a letter.').regex(/[0-9]/,'Include a number.');
export const southAfricanMobile=z.string().trim().transform(value=>value.replace(/[\s()-]/g,'')).pipe(z.string().regex(/^(?:\+27|0)[6-8]\d{8}$/,'Enter a valid South African mobile number.'));
export const registration=z.object({
 firstName:text(60),lastName:text(60),email,phone:southAfricanMobile,password:accountPassword,
 confirmPassword:z.string().max(128),terms:z.literal('on'),privacy:z.literal('on')
}).refine(value=>value.password===value.confirmPassword,{path:['confirmPassword'],message:'Passwords must match.'});
export const checkout=z.object({ids:z.array(text(80)).min(1).max(10).refine(ids=>new Set(ids).size===ids.length),name:text(120),email,phone,method:z.enum(['delivery','collection']),code:z.string().trim().max(40).optional(),notes:z.string().trim().max(500).optional()});
export function parseCheckout(body:unknown){
 const order=checkout.parse(body);
 return {...order,address:order.method==='delivery'?address.parse(body):null};
}
