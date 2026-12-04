import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const modulePath=process.env.INOVA_PGLITE_MODULE;
if(!modulePath)throw new Error('Set INOVA_PGLITE_MODULE to the PGlite dist/index.js path.');
const {PGlite}=await import(pathToFileURL(resolve(modulePath)).href);
const db=new PGlite();
try{
 await db.exec(`
 create role anon;
 create role authenticated;
 create role service_role;
 create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
 `);
 for(const name of ['migrations/001_store.sql','migrations/002_admin.sql','migrations/003_rate_limits.sql','migrations/004_email.sql','migrations/005_customer_lists.sql','migrations/006_catalogue_signals.sql','migrations/007_promotion_products.sql','migrations/008_verified_checkout.sql','migrations/009_address_book.sql','migrations/010_order_history.sql','migrations/011_daily_deals.sql','seed.sql']){
  await db.exec(await readFile('supabase/'+name,'utf8'));
 }
 await db.exec(`
 update settings set value=value||'{"collection_address":"Fixture","delivery_fee":135}'::jsonb where key='store';
 update products set is_active=true where slug='iphone-13';
 insert into inventory(variant_id,sku,stock_status,imei_number,purchase_cost)
 select variant_id,'ONE','available','test-secret',2500 from product_variants where sku='DEV-13-USED';
 insert into inventory(variant_id,sku,stock_status)
 select variant_id,'TWO','available' from product_variants where sku='DEV-13-USED';
 insert into promotions(promotion_name,discount_code,discount_type,discount_value,usage_limit,is_active)
 values('Fixture','TEST','fixed',100,1,true);
 `);
 const query=(sql,vars=[])=>db.query(sql,vars).then(result=>result.rows);
 const [device]=await query("select inventory_id from inventory where sku='ONE'");
 const [second]=await query("select inventory_id from inventory where sku='TWO'");
 const [devicePublic]=await query('select * from public_catalogue where id=$1',[device.inventory_id]);
 assert.equal(devicePublic.price,'4499.00');
 assert.equal('imei_number' in devicePublic,false);
 assert.equal('purchase_cost' in devicePublic,false);
 await db.exec('set role anon');
 await assert.rejects(query('select imei_number from inventory'),/permission denied/);
 await assert.rejects(query('select tracking_token_hash from orders'),/permission denied/);
 await db.exec('reset role');
 const [owner,other,unverified]=await query("insert into auth.users values(gen_random_uuid(),'owner@example.com','{}',now()),(gen_random_uuid(),'other@example.com','{}',now()),(gen_random_uuid(),'unverified@example.com','{}',null) returning id");
 await query('select merge_customer_lists($1,$2,$3)',[owner.id,[device.inventory_id],['iphone-13']]);
 assert.deepEqual((await query('select merge_customer_lists($1,$2,$3) lists',[other.id,[],[]]))[0].lists,{cart:[],saved:[]});
 assert.deepEqual((await query('select merge_customer_lists($1,$2,$3) lists',[owner.id,[],[]]))[0].lists,{cart:[device.inventory_id],saved:['iphone-13']});
 await query("select change_customer_list($1,'wishlist','iphone-13',false)",[owner.id]);
 assert.deepEqual((await query('select merge_customer_lists($1,$2,$3) lists',[owner.id,[],[]]))[0].lists.saved,[]);
 const customer={method:'collection',name:'Fixture',email:'fixture@example.com',phone:'0700000000',code:'TEST'};
 const checkout=(id,details,token,reserve,expected=null,userId=owner.id)=>
  query('select checkout_devices($1,$2,$3,$4,$5,$6,$7,$8) result',[[id],details,userId,token,reserve,'payfast',expected,'website']).then(([row])=>row.result);
 await assert.rejects(checkout(device.inventory_id,customer,'no-account',false,null,null),/Verified customer account required/);
 await assert.rejects(checkout(device.inventory_id,customer,'unverified',true,4399,unverified.id),/Verified customer account required/);
 const quoted=await checkout(device.inventory_id,customer,'quote',false);
 assert.equal(quoted.total,4399);
 await assert.rejects(checkout(device.inventory_id,customer,'wrong-price',true,0.01),/Review the updated order total/);
 const attempts=await Promise.allSettled([
  checkout(device.inventory_id,customer,'test-hash',true,4399),
  checkout(device.inventory_id,{...customer,code:''},'test-hash-2',true,4499)
 ]);
 assert.equal(attempts.filter(result=>result.status==='fulfilled').length,1);
 const [first]=await query("select order_reference,total_amount from orders where tracking_token_hash='test-hash'");
 assert.equal(first.total_amount,'4399.00');
 await assert.rejects(checkout(second.inventory_id,customer,'usage',false),/Invalid promotion/);
 await db.exec("select set_promotion_products((select promotion_id from promotions where discount_code='TEST'),array(select product_id from products where slug='iphone-13'))");
 assert.equal((await query('select count(*)::int n from promotion_products'))[0].n,1);
 const notify=(reference,transaction,amount,status='COMPLETE',provider='payfast')=>query('select confirm_payment($1,$2,$3,$4,$5)',[reference,transaction,amount,status,provider]);
 await assert.rejects(notify(first.order_reference,'101','43.99'),/Payment mismatch/);
 await assert.rejects(notify(first.order_reference,'101','4399.00','COMPLETE','payfast_sandbox'),/Payment mismatch/);
 await notify(first.order_reference,'101','4399.00');
 await notify(first.order_reference,'101','4399.00');
 assert.deepEqual((await query("select status from order_status_history order by history_id")).map(row=>row.status),['placed','pending_payment','payment_confirmed']);
 assert.equal((await query('select count(*)::int n from payments'))[0].n,1);
 assert.equal((await query("select max(verified_sales)::int sales from public_catalogue where slug='iphone-13'"))[0].sales,1);
 assert.equal((await query("select count(*)::int n from email_outbox where event_type='payment_payment_confirmed'"))[0].n,1);
 assert.equal((await query('select count(*)::int n from claim_order_emails(true)'))[0].n,3);
 assert.equal((await query('select count(*)::int n from claim_order_emails(true)'))[0].n,0);
 assert.equal((await query("select take_request('login','fixture',1) allowed"))[0].allowed,true);
 assert.equal((await query("select take_request('login','fixture',1) allowed"))[0].allowed,false);
 const late=await checkout(second.inventory_id,{...customer,code:''},'late',true,4499);
 await db.exec("update inventory set reserved_until=now()-interval '1 minute' where sku='TWO'");
 const fresh=await checkout(second.inventory_id,{...customer,code:''},'fresh',true,4499);
 await notify(late.reference,'102','4499.00');
 assert.equal((await query('select order_status from orders where order_reference=$1',[late.reference]))[0].order_status,'payment_review');
 await notify(fresh.reference,'103','4499.00','FAILED');
 assert.equal((await query("select stock_status from inventory where sku='TWO'"))[0].stock_status,'available');
 assert.equal((await query('select sales_summary() summary'))[0].summary.counts.verified_revenue,4399);
 console.log('PostgreSQL checks passed for migrations, isolation, price review, promotion limits, allocation, duplicate callbacks, failed and late payments.');
}finally{await db.close();}
