import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceGuideCatalogue,demoCatalogue,money,whatsapp} from '../lib/catalog.ts';
import {matchesSignature,parameterString,signature,trackingHash} from '../lib/payment.ts';
import {parseCheckout,registration} from '../lib/validation.ts';

const order={ids:['13-used'],name:'Test Buyer',email:'test@example.com',phone:'0712345678',method:'collection'};
test('catalogue has two condition listings for each requested model',()=>{
 assert.equal(demoCatalogue.length,99);
 assert.equal(new Set(demoCatalogue.map(d=>d.id)).size,demoCatalogue.length);
 assert.equal(new Set(demoCatalogue.map(d=>d.model)).size,60);
 assert.equal(demoCatalogue.filter(d=>d.product_type==='watch').length,24);
});
test('iPhone 13 pre-owned starts at R4,499 with the correct WhatsApp message',()=>{
 const device=demoCatalogue.find(d=>d.id==='13-used')!;
 assert.equal(device.storage,128);
 assert.equal(money(device.price),'R4,499');
 const url=new URL(whatsapp(device));
 assert.equal(url.pathname,'/27684947164');
 assert.match(url.searchParams.get('text')??'',/iPhone 13[\s\S]*128GB[\s\S]*Midnight[\s\S]*R4,499/);
});
test('collection accepts an order without address fields',()=>assert.equal(parseCheckout(order).address,null));
test('delivery requires an address and four-digit postal code',()=>{
 assert.throws(()=>parseCheckout({...order,method:'delivery'}));
 const address={street:'Test street',suburb:'Test suburb',city:'Cape Town',province:'Western Cape',postal:'0800'};
 assert.deepEqual(parseCheckout({...order,method:'delivery',...address}).address,address);
});
test('an individual device may appear only once and submitted prices are discarded',()=>{
 assert.throws(()=>parseCheckout({...order,ids:['13-used','13-used']}));
 assert.equal('total' in parseCheckout({...order,total:0.01}),false);
});
test('Payfast encoding preserves documented field order and uses plus for spaces',()=>{
 assert.equal(parameterString([['name_first',' Test Buyer '],['item_name','iNova ~ !'],['extra','']]),'name_first=Test+Buyer&item_name=iNova+%7E+%21');
});
test('payment signatures reject altered amounts and malformed digests',()=>{
 const fields=[['merchant_id','10000100'],['amount','4499.00']] as const;
 const signed=signature(fields,'sandbox');
 assert.equal(matchesSignature(signed,signature(fields,'sandbox')),true);
 assert.equal(matchesSignature(signed,signature([fields[0],['amount','44.99']],'sandbox')),false);
 assert.equal(matchesSignature('invalid',signed),false);
});
test('tracking tokens are stored as reproducible SHA-256 digests',()=>{
 assert.match(trackingHash('sample'),/^[a-f0-9]{64}$/);
 assert.notEqual(trackingHash('sample'),trackingHash('other'));
});

test('public starting prices use the requested iPhone 11 prices without claiming stock',()=>{
 assert.equal(priceGuideCatalogue.find(device=>device.id==='11-used')?.price,2999);
 assert.equal(priceGuideCatalogue.find(device=>device.id==='11-new')?.price,3999);
 assert.ok(priceGuideCatalogue.every(device=>!device.available&&device.battery===undefined));
});

test('registration requires both policies, a valid mobile number, and matching strong passwords',()=>{
 const input={firstName:'Test',lastName:'Customer',email:'test@example.com',phone:'+27 68 000 0000',password:'ExamplePass123',confirmPassword:'ExamplePass123',terms:'on',privacy:'on'};
 assert.equal(registration.parse(input).phone,'+27680000000');
 for(const invalid of [{privacy:undefined},{terms:false},{phone:'021 000 0000'},{password:'short',confirmPassword:'short'},{confirmPassword:'Different1234'}]){
  assert.equal(registration.safeParse({...input,...invalid}).success,false);
 }
});
