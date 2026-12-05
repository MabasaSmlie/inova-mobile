import {NextResponse as Response} from 'next/server';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import {adminUser,database} from '@/lib/server';
import {allowRequest,isCrossOrigin} from '@/lib/request-security';
type Props={params:Promise<{action:string}>};
const required=z.string().trim().min(1).max(200);
const optional=z.string().trim().max(4000);
const bool=z.union([z.boolean(),z.enum(['true','false'])]).transform(v=>v===true||v==='true');
const amount=z.coerce.number().gt(0).max(100000000);
const nullableAmount=z.preprocess(v=>v===''||v===undefined?null:v,amount.nullable());
const nullableCount=z.preprocess(v=>v===''||v===undefined?null:v,z.coerce.number().int().nonnegative().nullable());
const product=z.object({product_id:z.uuid().optional(),model_name:required,slug:z.string().regex(/^[a-z0-9-]{1,80}$/),description:optional,screen_size:optional,processor:optional,camera:optional,release_year:z.coerce.number().int().min(0).max(2100),is_featured:bool,is_new_arrival:bool.optional(),is_active:bool,
 product_type:z.enum(['iphone','watch','accessory','bundle']).optional(),category_id:z.uuid().or(z.literal('')).optional().transform(value=>value===''?null:value),
 specifications:z.string().max(4000).optional().transform(value=>value===undefined?undefined:
  Object.fromEntries(value.split(/\r?\n/).filter(line=>line.includes(':')).map(line=>{
   const separator=line.indexOf(':');
   return [line.slice(0,separator).trim(),line.slice(separator+1).trim()];
  })))});
const variant=z.object({variant_id:z.uuid().optional(),product_id:z.uuid(),sku:required,storage_capacity:z.coerce.number().int().nonnegative(),colour:optional,condition:z.enum(['Brand-new','Pre-owned']),price:amount,discount_price:nullableAmount,warranty_months:nullableCount,
 watch_case_size:optional.optional(),connectivity:optional.optional(),material:optional.optional()});
const stock=z.object({inventory_id:z.uuid().optional(),variant_id:z.uuid(),sku:required,imei_number:required.or(z.literal('')).optional(),serial_number:required.or(z.literal('')).optional(),battery_health:nullableCount,condition_grade:optional.nullable().optional(),purchase_cost:nullableAmount,selling_price_override:nullableAmount,stock_status:z.enum(['available','unavailable'])});
const promotion=z.object({promotion_id:z.uuid().optional(),promotion_name:required,discount_code:required.transform(v=>v.toUpperCase()),discount_type:z.enum(['percentage','fixed']),discount_value:amount,usage_limit:nullableCount,is_daily_deal:bool.optional(),end_date:z.union([z.literal(''),z.iso.date()]).transform(v=>v?v+'T21:59:59Z':null),is_active:bool});
const error=(message:string,status=400)=>Response.json({error:message},{status});
async function removeUnusedUpload(db:NonNullable<ReturnType<typeof database>>,productId:string,url:string){
 const path=url.split('/').slice(-2).join('/');
 const bucket=db.storage.from('product-images');
 if(!path.startsWith(productId+'/')||!/^[-a-f0-9]+\/(?:[-a-f0-9]+)\.(?:jpeg|png|webp)$/.test(path)||bucket.getPublicUrl(path).data.publicUrl!==url)return;
 const unused=await db.from('product_images').select('image_id').eq('image_url',url).limit(1);
 if(!unused.error&&unused.data.length===0){
  const result=await bucket.remove([path]);
  if(result.error)console.warn('Product image storage cleanup failed',{productId});
 }
}
export async function POST(request:Request,{params}:Props){
 if(isCrossOrigin(request))return error('Request origin rejected.',403);
 const user=await adminUser();
 const db=database();
 if(!user||!db)return error('Administrator access required.',403);
 const {action}=await params;
 if(!await allowRequest(request,'admin',user.id))return error('Too many requests. Try again shortly.',429);
 try{
  if(action==='image'){
   if(Number(request.headers.get('content-length')??0)>5000000)return error('Image exceeds the size limit.',413);
   const form=await request.formData();
   const productId=z.uuid().parse(form.get('product'));
   const imageId=z.uuid().optional().parse(form.get('replace')||undefined);
   const previous=imageId?(await db.from('product_images').select('image_url,variant_id,inventory_id,alt_text').eq('product_id',productId).eq('image_id',imageId).maybeSingle()).data:null;
   if(imageId&&!previous)return error('Image could not be found.',404);
   const variantId=previous?previous.variant_id??undefined:z.uuid().optional().parse(form.get('variant')||undefined);
   const inventoryId=previous?previous.inventory_id??undefined:z.uuid().optional().parse(form.get('inventory')||undefined);
   const alt=z.string().trim().max(200).parse(form.get('alt')??previous?.alt_text??'');
   let targetVariant=variantId;
   if(inventoryId){
    const {data}=await db.from('inventory').select('variant_id').eq('inventory_id',inventoryId).maybeSingle();
    if(!data||(variantId&&data.variant_id!==variantId))return error('Device does not match the selected variant.');
    targetVariant=data.variant_id;
   }
   if(targetVariant){
    const {data}=await db.from('product_variants').select('variant_id').eq('variant_id',targetVariant).eq('product_id',productId).maybeSingle();
    if(!data)return error('Variant does not belong to this product.');
   }
   const file=form.get('image');
   if(!(file instanceof File)||file.size<=12||file.size>4500000)return error('Choose an image under 4.5 MB.');
   let bytes:Buffer;
   try{
    const picture=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:32_000_000});
    const info=await picture.metadata();
    if(!['jpeg','png','webp'].includes(info.format)||Number(info.pages??1)>1)return error('Choose a still JPEG, PNG or WebP image.');
    bytes=await picture.autoOrient().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).webp({quality:86}).toBuffer();
   }catch{return error('Image could not be decoded. Choose a valid JPEG, PNG or WebP under 32 megapixels.');}
   const content_sha256=createHash('sha256').update(bytes).digest('hex');
   const path=productId+'/'+randomUUID()+'.webp';
   const bucket=db.storage.from('product-images');
   const upload=await bucket.upload(path,bytes,{contentType:'image/webp',cacheControl:'31536000'});
   if(upload.error)return error('Storage upload failed.',503);
   const image_url=bucket.getPublicUrl(path).data.publicUrl;
   const {error:failure}=imageId&&previous
    ?await db.from('product_images').update({image_url,alt_text:alt||null,content_sha256}).eq('product_id',productId).eq('image_id',imageId).eq('image_url',previous.image_url).select('image_id').single()
    :await db.from('product_images').insert({product_id:productId,variant_id:targetVariant,inventory_id:inventoryId,alt_text:alt||null,image_url,content_sha256});
   if(failure){
    await bucket.remove([path]);
    return failure.code==='23505'?error('This picture has already been uploaded. Choose a different photo.',409):error('Could not attach image to product.',409);
   }
   if(previous)await removeUnusedUpload(db,productId,previous.image_url);
   await db.from('audit_logs').insert({admin_id:user.id,action:previous?'image_replace':'image_upload',entity_type:'products',entity_id:productId});
   return Response.json({message:previous?'Image replaced.':'Image uploaded.'});
  }
  if(!request.headers.get('content-type')?.startsWith('application/json'))return error('JSON required.',415);
  const body=await request.text();
  if(body.length>30000)return error('Request too large.',413);
  const values=JSON.parse(body);
  if(action==='image-remove'){
   const {product,image}=z.object({product:z.uuid(),image:z.uuid()}).parse(values);
   const {data,error:failure}=await db.from('product_images').delete().eq('product_id',product).eq('image_id',image).select('image_url').single();
   if(failure||!data)return error('Image could not be removed.',409);
   await removeUnusedUpload(db,product,data.image_url);
   await db.from('audit_logs').insert({admin_id:user.id,action:'image_remove',entity_type:'products',entity_id:product});
   return Response.json({message:'Image removed.'});
  }
  if(action==='reconcile-payment'){
   const refund=z.object({payment:z.uuid(),reference:required}).parse(values);
   const {error:failure}=await db.rpc('reconcile_order_refund',{p_payment:refund.payment,p_admin:user.id,p_reference:refund.reference});
   return failure?error('Could not record the refund. Check the payment and refund reference.',409):Response.json({message:'Reconciliation refund recorded.'});
  }
  let entity:string|undefined;
  let result:{error:unknown};
  if(action==='support'){
   const data=z.object({request_id:z.uuid(),response:z.string().trim().min(1).max(2000)}).parse(values);
   const {error:failure}=await db.rpc('resolve_support_request',{p_request:data.request_id,p_admin:user.id,p_response:data.response});
   return failure?error('Could not resolve this request. Refresh the inbox and try again.',409):Response.json({message:'Reply saved and customer notified.'});
  }
  if(action==='accessory-stock'){
   const data=z.object({variant_id:z.uuid(),quantity:z.coerce.number().int().min(1).max(500),purchase_cost:nullableAmount,
    threshold:z.coerce.number().int().min(0).max(500)}).parse(values);
   entity=data.variant_id;
   result=await db.rpc('receive_accessory_stock',{p_variant:entity,p_quantity:data.quantity,p_cost:data.purchase_cost,p_threshold:data.threshold});
  }else if(action==='combo'){
   const data=z.object({product_id:z.uuid(),components:z.string().max(3000)}).parse(values);
   const items=z.array(z.object({variant_id:z.uuid(),quantity:z.coerce.number().int().min(1).max(20)})).min(2).max(10)
    .parse(data.components.split(',').map(component=>{const [variant_id,quantity]=component.trim().split(':');return {variant_id,quantity};}));
   entity=data.product_id;
   result=await db.rpc('configure_stocked_combo',{p_product:entity,p_components:items});
  }else if(action==='category'){
   const {category_id,...data}=z.object({category_id:z.uuid().optional(),category_name:required,slug:z.string().regex(/^[a-z0-9-]{1,80}$/),description:optional,is_active:bool}).parse(values);
   entity=category_id;
   result=entity?await db.from('categories').update(data).eq('category_id',entity):await db.from('categories').insert(data);
  }else if(action==='compatibility'){
   const data=z.object({variant_id:z.uuid(),models:z.string().max(2000)}).parse(values);
   entity=data.variant_id;
   result=await db.rpc('set_accessory_compatibility',{p_variant:entity,p_models:[...new Set(data.models.split(',').map(model=>model.trim()).filter(Boolean))]});
  }else if(action==='product'){
   const data=product.parse(values);entity=data.product_id;
   result=entity?await db.from('products').update(data).eq('product_id',entity):await db.from('products').insert(data);
  }else if(action==='variant'){
   const data=variant.parse(values);entity=data.variant_id;
   result=entity?await db.from('product_variants').update(data).eq('variant_id',entity):await db.from('product_variants').insert(data);
  }else if(action==='stock'){
   const data=stock.parse(values);entity=data.inventory_id;
   const clean={...data,imei_number:data.imei_number||undefined,serial_number:data.serial_number||undefined,purchase_cost:values.purchase_cost===undefined?undefined:data.purchase_cost};
   result=entity?await db.from('inventory').update(clean).eq('inventory_id',entity).in('stock_status',['available','unavailable']).select('inventory_id').single():await db.from('inventory').insert(clean);
  }else if(action==='promotion'){
   const data=promotion.parse(values);entity=data.promotion_id;
   result=entity?await db.from('promotions').update(data).eq('promotion_id',entity):await db.from('promotions').insert(data);
  }else if(action==='promotion-products'){
   entity=z.uuid().parse(values.promotion_id);
   const productIds=z.string().trim().transform(value=>value?value.split(/[,\s]+/):[]).pipe(z.array(z.uuid()).max(100)).parse(values.product_ids);
   result=await db.rpc('set_promotion_products',{p_promotion:entity,p_products:[...new Set(productIds)]});
  }else if(action==='order'){
   entity=z.uuid().parse(values.order_id);
   const state=z.enum(['processing','packed','ready_for_collection','shipped','out_for_delivery','delivered','collected']).parse(values.fulfilment_status);
   result=await db.rpc('update_fulfilment',{p_order:entity,p_state:state,p_tracking:optional.parse(values.tracking_number)});
  }else if(action==='cancel-unpaid-order'){
   entity=z.uuid().parse(values.order_id);
   result=await db.rpc('cancel_unpaid_order_as_admin',{p_order:entity,p_admin:user.id});
  }else if(action==='review'){
   entity=z.uuid().parse(values.review_id);
   result=await db.from('reviews').update({moderation_status:z.enum(['pending','approved','rejected']).parse(values.moderation_status)}).eq('review_id',entity);
  }else if(action==='return'){
   entity=z.uuid().parse(values.return_id);
   result=await db.rpc('update_return',{p_return:entity,p_state:z.enum(['approved','rejected','received','closed']).parse(values.return_status)});
  }else if(action==='refund'){
   entity=z.uuid().parse(values.return_id);
   result=await db.rpc('record_refund',{p_return:entity,p_reference:required.parse(values.provider_reference),p_amount:amount.parse(values.amount)});
  }else if(action==='settings'){
   const config=z.object({announcement:optional,banner_title:optional.optional(),banner_text:optional.optional(),collection_address:optional,
    delivery_estimate:z.string().trim().max(160).optional(),collection_estimate:z.string().trim().max(160).optional(),
    delivery_fee:nullableCount,reservation_minutes:z.preprocess(value=>value===''||value===undefined?30:value,z.coerce.number().int().min(5).max(120)),privacy:optional,terms:optional,returns:optional,warranty:optional}).parse(values);
   const {data}=await db.from('settings').select('value').eq('key','store').single();
   result=await db.from('settings').upsert({key:'store',value:{...data?.value,...config}});
   entity='store';
  }else return error('Unknown action.',404);
  if(result.error)return error('Could not save. Check the reference, status and values.',409);
  const audit=await db.from('audit_logs').insert({admin_id:user.id,entity_type:action,entity_id:entity,action:'save'});
  return Response.json({message:audit.error?'Saved. Audit log write failed.':'Saved.'});
 }catch(cause){
  return cause instanceof z.ZodError||cause instanceof SyntaxError?error('Some fields are invalid.'):error('Service unavailable.',503);
 }
}
