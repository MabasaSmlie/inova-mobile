import {accessoryGuideSlugs,catalogueIllustrations,type Device} from './catalog.ts';

export function cataloguePhoto(device:Device,credits:object){
 const {slug,condition,colour}=device;
 const suffix=condition==='Brand-new'?'-new':'-used';
 const illustrative=catalogueIllustrations.has(slug)||accessoryGuideSlugs.has(slug);
 const illustration=illustrative?slug:slug==='apple-watch-ultra-2'&&condition==='Brand-new'?slug+suffix:
  colour==='Midnight Green'&&['iphone-11-pro','iphone-11-pro-max'].includes(slug)?slug+suffix:null;
 if(illustration)return {path:'/catalogue/'+illustration+'-illustration.webp',kind:'illustration'} as const;
 const reference=[slug+suffix,...(condition==='Pre-owned'?[slug]:[])].find(key=>Object.hasOwn(credits,key));
 return reference?{path:'/catalogue/'+reference+'.webp',kind:'reference'} as const:null;
}
