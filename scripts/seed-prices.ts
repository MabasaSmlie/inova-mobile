import {catalogueIllustrations,demoCatalogue} from '../lib/catalog.ts';
import {writeFileSync} from 'node:fs';
const quote=(text:string)=>"'"+text.replaceAll("'","''")+"'";
const statements=['begin;','-- Proposed prices. Seeded models start hidden and this script creates no inventory.'];
for(const device of demoCatalogue){
 const {id,slug,model,year,screen,chip,camera,storage,colour,condition,price,featured,description='',product_type='iphone',category_slug='iphones'}=device;
 statements.push(
  'insert into products(model_name,slug,description,screen_size,processor,camera,release_year,is_featured,product_type,category_id) values ('+
  [quote(model),quote(slug),quote(description),quote(screen),quote(chip),quote(camera),year,featured===true,quote(product_type),'(select category_id from categories where slug='+quote(category_slug)+')'].join(',')+') on conflict (slug) do nothing;',
  'insert into product_variants(product_id,storage_capacity,colour,condition,price,sku) select product_id,'+
  [storage,quote(colour),quote(condition),price,quote('DEV-'+id.toUpperCase())].join(',')+' from products where slug='+quote(slug)+' on conflict do nothing;'
 );
}
for(const slug of catalogueIllustrations){
 const path='/catalogue/'+slug+'-illustration.webp';
 statements.push(
  'insert into product_images(product_id,image_url,alt_text,display_order) select product_id,'+
  [quote(path),quote('Catalogue illustration'),100].join(',')+' from products where slug='+quote(slug)+
  ' and not exists(select 1 from product_images where product_images.product_id=products.product_id);'
 );
}
statements.push('commit;');
writeFileSync('supabase/seed.sql',statements.join('\n')+'\n');
