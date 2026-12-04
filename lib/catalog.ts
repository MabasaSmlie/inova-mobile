export type Device = {
 id:string; slug:string; model:string; price:number; original?:number; condition:string; colour:string;
 storage:number; year:number; screen:string; chip:string; camera:string; image?:string; battery?:number;
 warranty?:number; available:boolean; featured?:boolean; new_arrival?:boolean; listed_at?:string; verified_sales?:number; description?:string; grade?:string; images?:string[]; reviews?:{rating:number;comment:string}[];
};

const models = [
 ['11',2500,4000,2019,64,'Black','6.1','A13 Bionic','Dual 12 MP'],
 ['12',3499,5499,2020,64,'Blue','6.1','A14 Bionic','Dual 12 MP'],
 ['13',4499,6499,2021,128,'Midnight','6.1','A15 Bionic','Dual 12 MP'],
 ['13 Pro',5499,7499,2021,128,'Sierra Blue','6.1','A15 Bionic','Triple 12 MP'],
 ['13 Pro Max',6499,8499,2021,128,'Sierra Blue','6.7','A15 Bionic','Triple 12 MP'],
 ['14',5999,7999,2022,128,'Midnight','6.1','A15 Bionic','Dual 12 MP'],
 ['14 Pro',7499,9499,2022,128,'Deep Purple','6.1','A16 Bionic','48 MP main'],
 ['14 Pro Max',8499,10499,2022,128,'Deep Purple','6.7','A16 Bionic','48 MP main'],
 ['15',7999,9499,2023,128,'Pink','6.1','A16 Bionic','48 MP main'],
 ['15 Pro',9499,11499,2023,128,'Natural Titanium','6.1','A17 Pro','48 MP main'],
 ['15 Pro Max',10999,12999,2023,256,'Natural Titanium','6.7','A17 Pro','48 MP main'],
 ['16',9999,11999,2024,128,'Ultramarine','6.1','A18','48 MP Fusion'],
 ['16 Pro',12499,14499,2024,128,'Desert Titanium','6.3','A18 Pro','48 MP Fusion'],
 ['16 Pro Max',13999,16499,2024,256,'Desert Titanium','6.9','A18 Pro','48 MP Fusion'],
 ['17',13499,15499,2025,256,'Lavender','6.3','A19','48 MP Fusion'],
 ['17 Pro',15499,18499,2025,256,'Cosmic Orange','6.3','A19 Pro','48 MP Fusion'],
 ['17 Pro Max',17499,20499,2025,256,'Cosmic Orange','6.9','A19 Pro','48 MP Fusion']
] as const;

export const demoCatalogue: Device[] = models.flatMap(([name,used,fresh,year,storage,colour,screen,chip,camera]) =>
 [used,fresh].map((price,index)=>({
  id:name.toLowerCase().replaceAll(' ','-') + (index ? '-new' : '-used'),
  slug:'iphone-'+name.toLowerCase().replaceAll(' ','-'), model:'iPhone '+name, price, year, storage,colour,screen,chip,camera,
  condition:index ? 'Brand-new' : 'Pre-owned', battery:index ? undefined : 90,available:true,
  featured:(name==='13'&&!index)||(name==='15'&&!!index)||(name==='14 Pro'&&!index)||(name==='16'&&!!index)
 }))
);
export const priceGuideCatalogue: Device[] = demoCatalogue.map(device=>({...device,available:false,battery:undefined}));
export const money = (value:number) => 'R'+value.toLocaleString('en-GB',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(value)?0:2});
export const whatsapp = (device?:Device) => 'https://wa.me/27684947164' + (device ? '?text='+encodeURIComponent(
 'Hello iNova Mobile.\n\nI am interested in purchasing the following iPhone:\n\nModel: '+device.model+'\nStorage: '+device.storage+'GB\nCondition: '+device.condition+'\nColour: '+device.colour+'\nPrice: '+money(device.price)+'\n\nPlease confirm availability.\n\nThank you.'
) : '');
export const demoMode = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_SUPABASE_URL;
