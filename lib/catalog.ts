export type ProductType='iphone'|'watch'|'accessory'|'bundle';
export type Device = {
 product_type?:ProductType; category_slug?:string; specifications?:Record<string,string>;
 variant_id?:string;watch_case_size?:string;connectivity?:string;material?:string;compatibility?:string[];bundle_contents?:{name:string;quantity:number}[];
 id:string; slug:string; model:string; price:number; original?:number; condition:string; colour:string;
 storage:number; year:number; screen:string; chip:string; camera:string; image?:string; battery?:number;
 warranty?:number; available:boolean; featured?:boolean; new_arrival?:boolean; listed_at?:string; verified_sales?:number; description?:string; grade?:string; images?:string[]; reviews?:{rating:number;comment:string}[];
};

const models = [
 ['XR',2499,3999,2018,64,'Black','6.1','A12 Bionic','12 MP'],
 ['11 Pro',2999,4499,2019,64,'Midnight Green','5.8','A13 Bionic','Triple 12 MP'],
 ['11 Pro Max',3499,4999,2019,64,'Midnight Green','6.5','A13 Bionic','Triple 12 MP'],
 ['12 Mini',2799,4299,2020,64,'Blue','5.4','A14 Bionic','Dual 12 MP'],
 ['12 Pro',3799,5499,2020,128,'Pacific Blue','6.1','A14 Bionic','Triple 12 MP'],
 ['12 Pro Max',4299,5999,2020,128,'Pacific Blue','6.7','A14 Bionic','Triple 12 MP'],
 ['13 Mini',3799,5499,2021,128,'Midnight','5.4','A15 Bionic','Dual 12 MP'],
 ['14 Plus',5499,7499,2022,128,'Midnight','6.7','A15 Bionic','Dual 12 MP'],
 ['15 Plus',7499,9499,2023,128,'Pink','6.7','A16 Bionic','48 MP main'],
 ['16 Plus',9499,11499,2024,128,'Ultramarine','6.7','A18','48 MP Fusion'],
 ['11',2999,3999,2019,64,'Black','6.1','A13 Bionic','Dual 12 MP'],
 ['12',3799,4499,2020,64,'Blue','6.1','A14 Bionic','Dual 12 MP'],
 ['13',4499,5999,2021,128,'Midnight','6.1','A15 Bionic','Dual 12 MP'],
 ['13 Pro',5499,6499,2021,128,'Sierra Blue','6.1','A15 Bionic','Triple 12 MP'],
 ['13 Pro Max',5499,7499,2021,128,'Sierra Blue','6.7','A15 Bionic','Triple 12 MP'],
 ['14',5999,6999,2022,128,'Midnight','6.1','A15 Bionic','Dual 12 MP'],
 ['14 Pro',6999,8499,2022,128,'Deep Purple','6.1','A16 Bionic','48 MP main'],
 ['14 Pro Max',7499,9499,2022,128,'Deep Purple','6.7','A16 Bionic','48 MP main'],
 ['15',7499,8499,2023,128,'Pink','6.1','A16 Bionic','48 MP main'],
 ['15 Pro',8999,10499,2023,128,'Natural Titanium','6.1','A17 Pro','48 MP main'],
 ['15 Pro Max',9499,11499,2023,256,'Natural Titanium','6.7','A17 Pro','48 MP main'],
 ['16',9499,10499,2024,128,'Ultramarine','6.1','A18','48 MP Fusion'],
 ['16 Pro',10499,12499,2024,128,'Desert Titanium','6.3','A18 Pro','48 MP Fusion'],
 ['16 Pro Max',11999,14499,2024,256,'Desert Titanium','6.9','A18 Pro','48 MP Fusion'],
 ['17',11499,13499,2025,256,'Lavender','6.3','A19','48 MP Fusion'],
 ['17 Pro',13499,15999,2025,256,'Cosmic Orange','6.3','A19 Pro','48 MP Fusion'],
 ['17 Pro Max',14999,17999,2025,256,'Cosmic Orange','6.9','A19 Pro','48 MP Fusion']
] as const;

const phones: Device[] = models.flatMap(([name,used,fresh,year,storage,colour,screen,chip,camera]) =>
 [used,fresh].map((price,index)=>({
  id:name.toLowerCase().replaceAll(' ','-') + (index ? '-new' : '-used'),
  slug:'iphone-'+name.toLowerCase().replaceAll(' ','-'), model:'iPhone '+name, price, year, storage,colour,screen,chip,camera,
  condition:index ? 'Brand-new' : 'Pre-owned', battery:index ? undefined : 90,available:true,
  description:'iPhone '+name+' with '+storage+'GB of storage in '+colour+'.',
  featured:(name==='13'&&!index)||(name==='15'&&!!index)||(name==='14 Pro'&&!index)||(name==='16'&&!!index)
 }))
);
const watches=[
 ['Series 4',1499,1699],['Series 5',1499,1799],['Series 6',1499,2299],['Series 7',1899,2799],
 ['Series 8',2299,3299],['Series 9',2999,4299],['Series 10',3799,4999],['Series 11',4499,5999],
 ['SE',1499,2299],['Ultra',4999,6499],['Ultra 2',5999,7999],['Ultra 3',7499,9499]
] as const;
const accessories=[
 ['Tempered glass screen protector',49,'screen-protectors'],['Privacy screen protector',59,'screen-protectors'],
 ['Clear iPhone pouch',99,'iphone-pouches'],['Silicone iPhone pouch',99,'iphone-pouches'],
 ['Camera lens protector',39,'camera-protectors'],['Shockproof iPhone cover',99,'iphone-covers'],
 ['Leather-style pouch',99,'iphone-pouches'],['Magnetic iPhone cover',129,'iphone-covers'],
 ['Screen protector and pouch combo',79,'combo-deals'],['Silicone watch strap',49,'watch-straps'],
 ['Watch screen protector',29,'watch-protectors'],['Watch protective cover',39,'watch-protectors'],
 ['Compatible watch charger',129,'watch-chargers'],['Stainless steel watch strap',99,'watch-straps'],
 ['Leather-style watch strap',99,'watch-straps'],['Watch strap and protector combo',69,'combo-deals']
] as const;
const electronics=[
 ['PlayStation 4',2999,'playstation-consoles','Pre-owned','Sony home console for PlayStation 4 games. Check the listing for included accessories.'],
 ['PlayStation 5',6999,'playstation-consoles','Pre-owned','Sony home console for PlayStation 5 games. Check the listing for the edition and included accessories.'],
 ['PlayStation controller',599,'playstation-accessories','Pre-owned','Wireless controller for PlayStation 4. Confirm platform compatibility before ordering.'],
 ['iPhone charger',149,'chargers','Brand-new','USB wall charger. Use with a charging cable suited to your iPhone.'],
 ['Lightning charging cable',79,'charging-cables','Brand-new','USB charging cable for devices with a Lightning port.']
] as const;
const slugify=(value:string)=>value.toLowerCase().replaceAll(' ','-');
export const catalogueIllustrations = new Set(['iphone-xr',...electronics.map(([name])=>slugify(name))]);
export const accessoryGuideSlugs = new Set(accessories.map(([model]) => slugify(model)));
const watchGuide:Device[]=watches.flatMap(([name,used,fresh])=>[used,fresh].map((price,index)=>{
 const slug=slugify('Apple Watch '+name);
 return {id:slug+(index?'-new':'-used'),slug,model:'Apple Watch '+name,price,product_type:'watch',category_slug:'apple-watches',
  condition:index?'Brand-new':'Pre-owned',colour:'',storage:0,year:0,screen:'',chip:'',camera:'',available:false,
  description:'Apple Watch '+name+' for activity tracking and notifications with a compatible iPhone.'};
}));
const accessoryGuide:Device[]=accessories.map(([model,price,category_slug])=>{
 const slug=slugify(model);
 return {id:slug,slug,model,price,category_slug,product_type:category_slug==='combo-deals'?'bundle':'accessory',
  condition:'Brand-new',colour:'',storage:0,year:0,screen:'',chip:'',camera:'',available:false,
  description:'Third-party compatible product. Check the listed compatibility before purchasing.'};
});
const electronicsGuide:Device[]=electronics.map(([model,price,category_slug,condition,description])=>{
 const slug=slugify(model);
 return {id:slug,slug,model,price,category_slug,condition,description,product_type:'accessory',
  colour:'',storage:0,year:0,screen:'',chip:'',camera:'',available:false};
});
export const demoCatalogue=[...phones,...watchGuide,...accessoryGuide,...electronicsGuide];
export const priceGuideCatalogue: Device[] = demoCatalogue.map(device=>({...device,available:false,battery:undefined}));
export const shoppingDepartments={
 iphones:'All iPhones','apple-watches':'Apple Watches','brand-new-watches':'Brand-New Apple Watches',
 'pre-owned-watches':'Pre-Owned Apple Watches',accessories:'Accessories','screen-protectors':'Screen Protectors',
 'pouches-covers':'Pouches and Covers','camera-protectors':'Camera Protectors','watch-straps':'Watch Straps',
 'watch-protectors':'Watch Protectors','watch-chargers':'Watch Chargers','combo-deals':'Combo Deals',
 'playstation':'PlayStation','playstation-consoles':'PlayStation Consoles','playstation-accessories':'PlayStation Controllers and Accessories',
 'charging':'Chargers and Cables','chargers':'Chargers','charging-cables':'Charging Cables',
 'iphone-covers':'iPhone Covers','iphone-pouches':'iPhone Pouches'
};
export function deviceOptions(device:Device){
 return [device.storage>0?device.storage+'GB':null,device.watch_case_size,device.connectivity,device.colour].filter(Boolean).join(' · ');
}
export const money = (value:number) => 'R'+value.toLocaleString('en-GB',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(value)?0:2});
export const whatsapp = (device?:Device) => 'https://wa.me/27684947164' + (device ? '?text='+encodeURIComponent(
 'Hello iNova Mobile.\n\nI am interested in purchasing the following iPhone:\n\nModel: '+device.model+'\nStorage: '+device.storage+'GB\nCondition: '+device.condition+'\nColour: '+device.colour+'\nPrice: '+money(device.price)+'\n\nPlease confirm availability.\n\nThank you.'
) : '');
export const demoMode = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_SUPABASE_URL;
