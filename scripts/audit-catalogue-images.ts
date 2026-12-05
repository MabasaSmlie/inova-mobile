import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {demoCatalogue} from '../lib/catalog.ts';
import {cataloguePhoto} from '../lib/catalogue-photos.ts';

const credits=JSON.parse(readFileSync('lib/photo-credits.json','utf8'));
const files=new Map(readdirSync('public/catalogue').filter(name=>name.endsWith('.webp')).map(name=>{
 const path='/catalogue/'+name;
 return [path,createHash('sha256').update(readFileSync('public'+path)).digest('hex')];
}));
const assignments=new Map<string,typeof demoCatalogue>();
const missing:string[]=[];
let illustrations=0;
for(const device of demoCatalogue){
 const photo=cataloguePhoto(device,credits);
 const hash=photo&&files.get(photo.path);
 if(!hash){missing.push(device.id);continue;}
 if(photo.kind==='illustration')illustrations++;
 const devices=assignments.get(hash)??[];
 devices.push(device);
 assignments.set(hash,devices);
}
const shared=[...assignments.values()].filter(devices=>devices.length>1);
const collisions=shared.filter(devices=>new Set(devices.map(device=>device.slug)).size>1);
const aliases=files.size-new Set(files.values()).size;
console.log(`Checked ${demoCatalogue.length} listings and ${files.size} local images. Found ${illustrations} illustrated listings and ${aliases} byte-identical file aliases.`);
for(const devices of shared)console.log('Image shared by: '+devices.map(device=>device.id).join(', '));
if(missing.length)console.error('Listings missing an image: '+missing.join(', '));
console.log(`Found ${collisions.length} images assigned to different product models.`);
if(missing.length||collisions.length)process.exitCode=1;
