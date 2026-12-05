'use client';
import {useCallback,useEffect,useRef,useState,type SetStateAction} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ArrowRight,ChevronRight,Heart,Search,ShoppingBag,Moon,Sun,Menu,X,Smartphone,ShieldCheck,Truck,MessagesSquare,GitCompare,Tags} from 'lucide-react';
import {motion} from 'framer-motion';
import {deviceOptions,money,priceGuideCatalogue,shoppingDepartments,whatsapp,type Device} from '@/lib/catalog';
import {cataloguePhoto} from '@/lib/catalogue-photos';
import photoCredits from '@/lib/photo-credits.json';
import {Checkout,Customer,CustomerSupport,FormBox,request} from './workflows';

const nav=[['All Products','/shop'],['All iPhones','/iphones'],['Apple Watches','/apple-watches'],['PlayStation','/playstation'],['Accessories','/accessories'],['Combo Deals','/combo-deals'],['Daily Deals','/daily-deals'],['Special Offers','/offers'],['New Arrivals','/new-arrivals'],['Track Order','/track'],['Help Centre','/help']];
const departments=[
 {label:'All iPhones',href:'/shop',icon:Smartphone},
 {label:'Brand-new',href:'/brand-new',icon:ShoppingBag},
 {label:'Pre-owned',href:'/pre-owned',icon:ShieldCheck},
 {label:'Special offers',href:'/offers',icon:Tags},
 {label:'Compare iPhones',href:'/compare',icon:GitCompare}
];
const priceBands=[
 {key:'under-3000',label:'Under R3,000',min:0,max:3000},
 {key:'3000-5000',label:'R3,000 to R5,000',min:3000,max:5000},
 {key:'5000-8000',label:'R5,000 to R8,000',min:5000,max:8000},
 {key:'8000-12000',label:'R8,000 to R12,000',min:8000,max:12000},
 {key:'over-12000',label:'Above R12,000',min:12000,max:Infinity}
];
const titles:Record<string,string>={...shoppingDepartments,shop:'Shop All Products','brand-new':'Brand-New iPhones','pre-owned':'Pre-Owned iPhones',offers:'Special Offers','daily-deals':'Daily Deals','new-arrivals':'New Arrivals',wishlist:'Your wishlist'};
function matchesDepartment(device:Device,page:string){
 const type=device.product_type??'iphone';
 if(['iphones','brand-new','pre-owned'].includes(page))return type==='iphone';
 if(page==='apple-watches')return type==='watch';
 if(page==='brand-new-watches')return type==='watch'&&device.condition==='Brand-new';
 if(page==='pre-owned-watches')return type==='watch'&&device.condition==='Pre-owned';
 if(page==='playstation')return Boolean(device.category_slug?.startsWith('playstation-'));
 if(page==='charging')return ['charging','chargers','charging-cables'].includes(device.category_slug??'');
 if(page==='pouches-covers')return ['pouches-covers','iphone-covers','iphone-pouches'].includes(device.category_slug??'');
 if(page==='accessories')return type==='accessory';
 return !Object.hasOwn(shoppingDepartments,page)||device.category_slug===page;
}
const art:Record<string,string>={'iphone-13':'13','iphone-15':'15','iphone-14-pro':'14-pro','iphone-16':'16'};
type Settings={announcement?:string;banner_title?:string;banner_text?:string;delivery_fee?:number|null;collection_address?:string;delivery_estimate?:string;collection_estimate?:string;privacy?:string;terms?:string;returns?:string;warranty?:string};
type Props={page:string;slug?:string;products:Device[];demo:boolean;priceGuide?:boolean;connected:boolean;signedIn?:boolean;paymentAvailable?:boolean;settings:Settings;deals?:{promotion_name:string;discount_code:string;end_date:string}[]};
const questions=[
 ['What is the difference between brand-new and pre-owned?','A pre-owned device listing shows its available battery health and device condition.'],
 ['Can I collect my order?','Choose collection during checkout when it is available. Your order status shows the collection instructions.'],
 ['Can I ask about a phone on WhatsApp?','Yes. Use the WhatsApp support link for enquiries. Place orders and pay through the website.'],
 ['How do I track my order?','Use the private tracking key supplied at checkout or sign in to view your order history.']
];
function FAQ(){return <div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;}
function photoKind(p:Device){
 if(p.image)return p.image.endsWith('-illustration.webp')?'illustration':undefined;
 return cataloguePhoto(p,photoCredits)?.kind;
}
function Photo({p,demo,eager=false}:{p:Device;demo:boolean;eager?:boolean}){
 const kind=photoKind(p);
 const src=p.image||cataloguePhoto(p,photoCredits)?.path||(demo&&art[p.slug]?'/devices-'+art[p.slug]+'.jpg':'');
 return src?<Image src={src} width={450} height={450} loading={eager?'eager':'lazy'} unoptimized
  className={kind?'reference-photo':undefined} alt={p.model+(kind==='reference'?' reference photo':kind==='illustration'?' illustration':'')}/>:<Smartphone size={66} strokeWidth={1}/>;
}
function useLocal<T,>(name:string,initial:T){
 const [value,setValue]=useState(initial);
 const current=useRef(initial);
 const loaded=useRef(false);
 const read=useCallback(()=>{
  if(!loaded.current){
   try{
    const stored=localStorage.getItem(name);
    if(stored!==null)current.current=JSON.parse(stored) as T;
   }catch{ /* Fall back to the in-memory value. */ }
   loaded.current=true;
  }
  return current.current;
 },[name]);
 useEffect(()=>{queueMicrotask(()=>setValue(read()));},[read]);
 const save=useCallback((update:SetStateAction<T>)=>{
  const previous=read();
  const next=typeof update==='function'?(update as (value:T)=>T)(previous):update;
  current.current=next;
  try{localStorage.setItem(name,JSON.stringify(next));}catch{ /* Keep the in-memory value. */ }
  setValue(next);
 },[name,read]);
 return [value,save] as const;
}

export default function Store({page,slug,products,demo,priceGuide,connected,signedIn=false,paymentAvailable=false,settings,deals=[]}:Props){
 const query=useSearchParams();
 const [guestCart,setGuestCart]=useLocal<string[]>('inova-cart',[]);
 const [guestSaved,setGuestSaved]=useLocal<string[]>('inova-wishlist-slugs',[]);
 const [accountLists,setAccountLists]=useState<{cart:string[];saved:string[]}|null>(null);
 const [listSyncFailed,setListSyncFailed]=useState(false);
 const cart=[...new Set([...(accountLists?.cart??[]),...guestCart])];
 const saved=accountLists?.saved??guestSaved;
 useEffect(()=>{
  if(!connected)return;
  let alive=true;
  const read=(name:string):string[]=>{try{const value=JSON.parse(localStorage.getItem(name)??'[]');return Array.isArray(value)?value.filter(item=>typeof item==='string'):[];}catch{return [];}};
  request('lists',{cart:[...new Set(read('inova-cart'))].filter(id=>/^[a-f0-9-]{36}$/.test(id)).slice(0,100),saved:[...new Set(read('inova-wishlist-slugs'))].slice(0,100)}).then(result=>{
   if(!alive)return;
   setAccountLists(result);setGuestCart(items=>items.filter(id=>!result.cart.includes(id)));setGuestSaved([]);
  }).catch(()=>{if(alive)setListSyncFailed(true);});
  return ()=>{alive=false;};
 },[connected,setGuestCart,setGuestSaved]);
 const [later,setLater]=useLocal<string[]>('inova-save-for-later',[]);
 const [banner,setBanner]=useState(0);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [recent,setRecent]=useLocal<string[]>('inova-recent',[]);
 useEffect(()=>{if(slug)queueMicrotask(()=>setRecent(previous=>[slug,...previous.filter(item=>item!==slug)].slice(0,8)));},[slug,setRecent]);
 const [compare,setCompare]=useLocal<string[]>('inova-compare',[]);
 const [dark,setDark]=useLocal('inova-dark',false);
 const [menu,setMenu]=useState(false);
 const [search,setSearch]=useState(query.get('q')??'');
 const [filter,setFilter]=useState<Record<string,string>>({});
 const [limit,setLimit]=useState(8);
 const [variant,setVariant]=useState('');
 const [compatibility,setCompatibility]=useState('');
 const [zoom,setZoom]=useState(false);
 const [photo,setPhoto]=useState('');
 const [toast,setToast]=useState('');
 const [quantity,setQuantity]=useState(1);
 const adding=useRef(false);
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),2500);return()=>clearTimeout(timer);},[toast]);
 async function changeList(list:'cart'|'wishlist',key:string,add:boolean){
  const update=(items:string[])=>add?(items.includes(key)?items:[...items,key]):items.filter(item=>item!==key);
  if(list==='cart'&&!add)setGuestCart(update);
  if(accountLists&&(list==='wishlist'||accountLists.cart.includes(key)||products.some(product=>product.id===key&&product.available))){
   try{await request('list-change',{list,key,add});}
   catch(error){setToast((error as Error).message);return false;}
   const field=list==='cart'?'cart':'saved';
   setAccountLists(previous=>previous?{...previous,[field]:update(previous[field])}:previous);
  }else if(list==='cart'){setGuestCart(update);}
  else{setGuestSaved(update);}
  return true;
 }
 const bagGroupKey=(p:Device)=>p.variant_id&&(p.product_type==='accessory'||p.product_type==='bundle'||p.condition==='Brand-new')
  ?[p.variant_id,p.price,p.warranty,p.grade].join(':'):p.id;
 const canPurchase=(p:Device)=>p.available&&!demo&&!priceGuide;
 const canAdd=(p:Device)=>Boolean(priceGuide)||canPurchase(p);
 const availableUnits=(p:Device)=>bagGroupKey(p)!==p.id
  ?products.filter(device=>bagGroupKey(device)===bagGroupKey(p)&&canAdd(device)&&!cart.includes(device.id))
  :canAdd(p)&&!cart.includes(p.id)?[p]:[];
 async function add(p:Device,count=1){
  if(adding.current)return;
  const units=availableUnits(p).slice(0,count);
  if(!units.length){setToast('No more units of this product are available.');return;}
  adding.current=true;
  try{
   for(const unit of units){
    if(!await changeList('cart',unit.id,true))return;
   }
   setToast(p.model+' added to your bag');
  }finally{adding.current=false;}
 }
 function save(slug:string){void changeList('wishlist',slug,!saved.includes(slug));}
 function compareDevice(id:string){if(compare.includes(id))setCompare(compare.filter(x=>x!==id));else if(compare.length<3)setCompare([...compare,id]);else setToast('Choose up to three devices.');}
 const checkoutDevice=page==='checkout'?query.get('device'):null;
 const waitingForBag=signedIn&&connected&&!checkoutDevice&&!accountLists;
 const purchasable=products.filter(p=>canPurchase(p)&&(checkoutDevice?p.id===checkoutDevice:cart.includes(p.id)));
 const selected=page==='cart'?products.filter(p=>cart.includes(p.id)):purchasable;
 const missingItems=page==='cart'?cart.filter(id=>!products.some(product=>product.id===id)):[];
 const unavailable=checkoutDevice?purchasable.length===0:cart.length!==purchasable.length;
 const bagGroups=new Map<string,Device[]>();
 for(const item of selected){
  const key=bagGroupKey(item);
  const group=bagGroups.get(key);
  if(group)group.push(item);
  else bagGroups.set(key,[item]);
 }
 const subtotal=selected.reduce((sum,p)=>sum+p.price,0);
 const checkoutSubtotal=purchasable.reduce((sum,p)=>sum+p.price,0);
 const featured=products.filter(p=>p.featured).slice(0,4);
 const newestFirst=(a:Device,b:Device)=>(b.listed_at??'').localeCompare(a.listed_at??'')||b.year-a.year;
 const mostPopularFirst=(a:Device,b:Device)=>(b.verified_sales??0)-(a.verified_sales??0);
 const newArrivals=products.filter(p=>p.available&&(demo||p.new_arrival)).sort(newestFirst);
 const popular=products.filter(p=>p.available&&Number(p.verified_sales)>0).sort(mostPopularFirst);
 const uniqueModels=(items:Device[])=>items.filter((p,i,list)=>list.findIndex(d=>d.slug===p.slug)===i).slice(0,4);
 const lastViewed=products.find(p=>p.slug===recent[0]);
 const recommended=lastViewed?uniqueModels(products.filter(p=>p.slug!==lastViewed.slug&&p.condition===lastViewed.condition).sort((a,b)=>Math.abs(a.price-lastViewed.price)-Math.abs(b.price-lastViewed.price))):[];
 const reviews=uniqueModels(products.filter(p=>p.reviews?.length));
 const offer=products.find(p=>p.slug==='iphone-13'&&p.storage===128&&p.condition==='Pre-owned'&&p.price===4499&&p.available);
 const variants=products.filter(p=>p.slug===slug);
 const product=variants.find(p=>p.id===(variant||query.get('device')))||variants[0];
 const quantityLimit=product?Math.min(10,availableUnits(product).length):0;
 const selectedQuantity=Math.max(1,Math.min(quantity,quantityLimit));
 const compatibleAccessories=product?uniqueModels(products.filter(device=>device.available&&device.compatibility?.includes(product.model))):[];
 const priceBand=priceBands.find(band=>band.key===query.get('price'));
 const filtered=products.filter(p=>
  matchesDepartment(p,page)&&(!filter.category||matchesDepartment(p,filter.category))&&
  (page!=='brand-new'||p.condition==='Brand-new')&&(page!=='pre-owned'||p.condition==='Pre-owned')&&(page!=='wishlist'||saved.includes(p.slug))&&
  (page!=='offers'||(p.original??0)>p.price)&&(page!=='new-arrivals'||(p.available&&(demo||p.new_arrival)))&&(!priceBand||((priceBand.key==='over-12000'?p.price>priceBand.min:p.price>=priceBand.min)&&(priceBand.key==='8000-12000'?p.price<=priceBand.max:p.price<priceBand.max)))&&[p.model,p.colour,p.condition,p.storage+'GB'].join(' ').toLowerCase().includes(search.trim().toLowerCase())&&
  ['model','storage','colour','condition'].every(key=>!filter[key]||String(p[key as keyof Device])===filter[key])&&
  (!filter.availability||p.available===(filter.availability==='In stock'))&&(!filter.max||p.price<=Number(filter.max))&&(!filter.battery||(p.battery??0)>=Number(filter.battery))&&
  (!filter.watch_case_size||p.watch_case_size===filter.watch_case_size)&&(!filter.connectivity||p.connectivity===filter.connectivity)&&
  (!filter.compatibility||p.compatibility?.includes(filter.compatibility))&&
  (!filter.rating||Boolean(p.reviews?.length&&p.reviews.reduce((sum,review)=>sum+review.rating,0)/p.reviews.length>=Number(filter.rating)))
 );
 const wishlistCards=new Map<string,Device>();
 if(page==='wishlist'){
  for(const item of filtered){
   const prior=wishlistCards.get(item.slug);
   if(!prior||(!prior.available&&item.available))wishlistCards.set(item.slug,item);
  }
 }
 const visible=(page==='wishlist'?[...wishlistCards.values()]:filtered)
  .sort((a,b)=>filter.sort==='Lowest price'?a.price-b.price:filter.sort==='Highest price'?b.price-a.price:filter.sort==='Newest arrivals'?newestFirst(a,b):filter.sort==='Most popular'?mostPopularFirst(a,b):0);
 function options(key:string,label:string,choices:string[]){
  return <select key={key} aria-label={label} value={filter[key]||''} onChange={e=>{setFilter({...filter,[key]:e.target.value});setLimit(8);}}><option value="">{label}</option>{[...new Set(choices)].map(value=><option key={value}>{value}</option>)}</select>;
 }
 function cards(items:Device[]){
  return <div className="cards">{items.map((p,index)=><article className="card" key={p.id}>
   <div className="card-media"><span className={'pill '+(p.condition==='Brand-new'?'blue':'')}>{p.condition}</span><button className="icon favourite" aria-label="Toggle wishlist" aria-pressed={saved.includes(p.slug)} onClick={()=>save(p.slug)}><Heart size={18} fill={saved.includes(p.slug)?'currentColor':'none'}/></button>
   <Link aria-label={'View '+p.model} href={'/product/'+p.slug+'?device='+p.id}><Photo p={p} demo={demo||Boolean(priceGuide)} eager={index===0}/>{photoKind(p)&&<span className="catalogue-illustration">{photoKind(p)==='illustration'?'Illustration':'Reference photo'}</span>}</Link></div>
   <div className="card-info"><Link className="product-title" href={'/product/'+p.slug+'?device='+p.id}>{p.model}</Link><p>{[deviceOptions(p),p.battery!==undefined?p.battery+'% battery':null].filter(Boolean).join(' · ')}</p>
   <div className="card-price"><strong>{priceGuide?'From ':''}{money(p.price)}</strong>{p.original&&<del>{money(p.original)}</del>}<small>{priceGuide?'Guide listing':demo?'Preview stock':p.available?'In stock':'Sold out'}</small></div>
   {canAdd(p)&&p.compatibility?.length?<Link className="button outline full" href={'/product/'+p.slug+'?device='+p.id}>Choose compatible device</Link>:
    <button className="button primary full" disabled={!canAdd(p)} onClick={()=>add(p)}><ShoppingBag size={16}/> Add to Bag</button>}</div>
  </article>)}</div>;
 }
 return <div className="retail-store">
  {page==='checkout'?<header className="checkout-header"><div className="wrap">
   <Link href="/" className="logo"><span className="logo-mark"><Smartphone size={20}/></span><span>iNova <b>Mobile</b></span></Link>
   <Link className="text-link" href="/help">Help Centre</Link>
  </div></header>:<>
  <div className="announcement"><span className="signal"/>{settings.announcement||'Premium iPhones. Smart Prices.'}<span className="announce-divider"/><a href={whatsapp()}>Chat with us on WhatsApp</a></div>
  <header className="header"><div className="wrap header-inner">
   <Link href="/" className="logo"><span className="logo-mark"><Smartphone size={20}/></span><span>iNova <b>Mobile</b></span></Link>
   <form action="/shop" className="retail-search" role="search"><input type="search" name="q" list="search-models" aria-label="Search products" placeholder="Search phones, watches and accessories" defaultValue={query.get('q')??''}/><button className="icon" type="submit" aria-label="Search"><Search size={20}/></button><datalist id="search-models">{[...new Set(products.map(device=>device.model))].map(model=><option value={model} key={model}/>)}</datalist></form>
   <div className="actions"><div className="retail-account-links"><Link href="/login">Log in</Link><Link href="/register">Register</Link><Link href="/account">My Account</Link><Link href="/orders">My Orders</Link></div><Link href="/wishlist" className="icon optional" aria-label="Wishlist"><Heart size={20}/></Link><Link href="/cart" className="icon bag" aria-label="Shopping bag"><ShoppingBag size={20}/><span>{cart.length}</span></Link><button className="icon" aria-label="Toggle colour theme" onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button><button className="icon menu-button" aria-label="Toggle menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
  </div><nav className={menu?'wrap nav retail-nav open':'wrap nav retail-nav'} aria-label="Main navigation">{nav.map(([label,href])=><Link className={href==='/'+page?'active':''} key={href} href={href} onClick={()=>setMenu(false)}>{label}</Link>)}<div className="mobile-account-links"><Link href="/login">Log in</Link><Link href="/register">Register</Link><Link href="/account">My Account</Link><Link href="/orders">My Orders</Link><Link href="/wishlist">Wishlist</Link></div></nav></header>
  </>}
  <main>
   {page==='home'&&<>
    <div className="wrap storefront-lead">
    <nav className="store-departments" aria-label="Shop categories">
     <h2>Shop iPhones</h2>
     {departments.map(({href,label,icon:Icon})=><Link key={href} href={href}><Icon size={17}/><span>{label}</span><ChevronRight size={15}/></Link>)}
     <Link href="/#models"><Search size={17}/><span>Shop by model</span><ChevronRight size={15}/></Link>
    </nav>
    <section className="hero" aria-label="Store promotions"><motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} className="hero-copy"><h1>{banner&&settings.banner_title?settings.banner_title:<>Your Dream iPhone.<br/><em>Your Budget.</em></>}</h1><p>{banner&&settings.banner_text?settings.banner_text:'Shop affordable iPhones, Apple Watches and accessories at iNova Mobile.'}</p>
     {offer&&<div className="hero-price">{demo&&<small>Development catalogue</small>}<span>iPhone 13 from <strong>{money(offer.price)}</strong></span></div>}
     <div className="buttons"><Link className="button primary" href="/shop">Shop Now</Link><Link className="button ghost" href="/offers">View Special Offers</Link></div>
    {settings.banner_title&&<div className="buttons banner-switch" aria-label="Promotion slides"><button type="button" className="button ghost" aria-pressed={banner===0} onClick={()=>setBanner(0)}>Shop iPhones</button><button type="button" className="button ghost" aria-pressed={banner===1} onClick={()=>setBanner(1)}>Current promotion</button></div>}
    </motion.div></section>
    <aside className="store-shortcuts" aria-label="Offers and order shortcuts">
     <Link href="/daily-deals"><Tags size={23}/><span><strong>Daily Deals</strong><small>See active promotions</small></span><ArrowRight size={17}/></Link>
     <Link href="/track"><Truck size={23}/><span><strong>Track your order</strong><small>Check the latest status</small></span><ArrowRight size={17}/></Link>
    </aside>
    </div>
    {priceGuide&&<p className="wrap notice storefront-price-guide">Showing guide prices. Add guide listings to your bag while you browse. Checkout opens when stock is published.</p>}
    <section className="wrap trust" aria-label="Shopping at iNova Mobile">
     <div><ShieldCheck/><span><strong>Secure checkout</strong><small>Payfast when enabled</small></span></div><div><Truck/><span><strong>Delivery & collection</strong><small>Choose at checkout</small></span></div><div><Smartphone/><span><strong>Device condition</strong><small>See details before you buy</small></span></div><div><MessagesSquare/><span><strong>Customer support</strong><small>Chat with us on WhatsApp</small></span></div>
    </section>
    <section className="wrap section featured"><div className="section-top"><h2>Featured Products</h2><Link href="/shop" className="text-link">View all products <ArrowRight size={16}/></Link></div>{featured.length?cards(featured):<p>No featured devices are listed yet.</p>}</section>
    <section className="wrap section"><h2>Shop by department</h2><div className="retail-chips">{[
     ['brand-new','Brand-new iPhones'],['pre-owned','Pre-owned iPhones'],
     ...Object.entries(shoppingDepartments)
    ].map(([slug,name])=><Link className="button outline" key={slug} href={'/'+slug}>{name}</Link>)}</div></section>
    <section className="wrap section" id="models"><h2>Shop by Model</h2><div className="retail-chips">{[...new Set(products.filter(device=>matchesDepartment(device,'iphones')).map(device=>device.model))].map(model=><Link className="button outline" key={model} href={'/iphones?q='+encodeURIComponent(model)}>{model}</Link>)}</div></section>
    <section className="wrap section"><h2>Shop by Price</h2><div className="retail-chips">{priceBands.map(band=><Link className="button outline" key={band.key} href={'/shop?price='+band.key}>{band.label}</Link>)}</div></section>
    {deals.length>0&&<section className="wrap section"><h2>Daily Deals</h2><Link className="text-link" href="/daily-deals">See current deal codes and expiry dates</Link></section>}
    {newArrivals.length>0&&<section className="wrap section"><h2>New arrivals</h2>{cards(uniqueModels(newArrivals))}</section>}
    {popular.length>0&&<section className="wrap section"><h2>Popular iPhones</h2>{cards(uniqueModels(popular))}</section>}
    {recommended.length>0&&<section className="wrap section"><h2>Recommended for you</h2>{cards(recommended)}</section>}
    {reviews.length>0&&<section className="wrap section"><h2>Verified Customer Reviews</h2><div className="cards">{reviews.map(p=><article className="panel" key={p.slug}><Link className="text-link" href={'/product/'+p.slug}>{p.model}</Link><p>{p.reviews?.[0]?.rating} / 5</p><p>{p.reviews?.[0]?.comment}</p></article>)}</div></section>}
    {recent.some(slug=>products.some(product=>product.slug===slug))&&<section className="wrap section"><h2>Recently viewed</h2>{cards(recent.flatMap(slug=>products.find(product=>product.slug===slug)??[]).slice(0,4))}</section>}
    <section className="wrap section split"><div><h2>Frequently asked questions</h2><p><Link className="text-link" href="/help">Visit the Help Centre</Link></p><FAQ/></div><div><h2>Get updates</h2><p>Sign up for stock updates and offers from iNova Mobile.</p><FormBox action="newsletter" fields={[['email','Email address','email']]} label="Subscribe"/></div></section>
   </>}
   {page==='daily-deals'&&<section className="wrap section narrow"><h1>Daily Deals</h1>{deals.length?deals.map(deal=><article className="panel" key={deal.discount_code}><h2>{deal.promotion_name}</h2><p>Use code <strong>{deal.discount_code}</strong> at checkout on eligible devices. Ends <time dateTime={deal.end_date}>{new Date(deal.end_date).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</time>.</p></article>):<p>No Daily Deals are active right now. <Link className="text-link" href="/offers">See Special Offers</Link></p>}</section>}
   {titles[page]&&page!=='daily-deals'&&<section className="wrap section"><h1>{titles[page]}</h1>{priceBand&&<p>{priceBand.label} ? <Link className="text-link" href="/shop">Clear price range</Link></p>}{priceGuide&&<p className="notice">Starting prices. Add guide listings to your bag while you browse. Checkout opens when stock is published.</p>}{demo&&<p className="notice">Development catalogue. Prices and stock are for preview purposes.</p>}
    <div className={page==='wishlist'?'':'catalogue-layout'}>{page!=='wishlist'&&<aside className="filters" id="filters"><button type="button" className="button outline filter-toggle" aria-expanded={filtersOpen} aria-controls="catalogue-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>Filters</button><div id="catalogue-filters" className={filtersOpen?'filter-controls open':'filter-controls'}><label className="search"><Search size={18}/><input aria-label="Search iPhones" placeholder="Search iPhones" value={search} onChange={e=>{setSearch(e.target.value);setLimit(8);}}/></label><div className="filter-row">
     {page==='shop'&&<select aria-label="Department" value={filter.category??''} onChange={event=>{setFilter({...filter,category:event.target.value});setLimit(8);}}><option value="">All departments</option>{Object.entries(shoppingDepartments).map(([slug,name])=><option value={slug} key={slug}>{name}</option>)}</select>}
     {options('model','Model',products.map(p=>p.model))}{options('storage','Storage (GB)',products.filter(p=>p.storage>0).map(p=>String(p.storage)))}{options('colour','Colour',products.map(p=>p.colour).filter(Boolean))}{options('condition','Condition',['Brand-new','Pre-owned'])}{connected&&!priceGuide&&options('availability','Availability',['In stock','Sold out'])}
     {products.some(p=>p.watch_case_size)&&options('watch_case_size','Watch case size',products.flatMap(p=>p.watch_case_size?[p.watch_case_size]:[]))}
     {products.some(p=>p.connectivity)&&options('connectivity','Connectivity',products.flatMap(p=>p.connectivity?[p.connectivity]:[]))}
     {products.some(p=>p.compatibility?.length)&&options('compatibility','Compatible model',products.flatMap(p=>p.compatibility??[]))}
     {products.some(p=>p.reviews?.length)&&<select aria-label="Minimum customer rating" value={filter.rating??''} onChange={event=>{setFilter({...filter,rating:event.target.value});setLimit(8);}}>
      <option value="">Any customer rating</option><option value="4">4 stars and up</option><option value="3">3 stars and up</option>
     </select>}
     <input type="number" min="0" aria-label="Maximum price" placeholder="Max price (R)" value={filter.max||''} onChange={e=>setFilter({...filter,max:e.target.value})}/><input type="number" min="0" max="100" aria-label="Minimum battery health" placeholder="Min battery %" value={filter.battery||''} onChange={e=>setFilter({...filter,battery:e.target.value})}/>
    </div></div></aside>}<div className="catalogue-results"><div className="catalogue-toolbar"><p className="muted">{visible.length} {visible.length===1?'device':'devices'}</p>{page!=='wishlist'&&options('sort','Sort by',['Lowest price','Highest price','Newest arrivals',...(products.some(p=>Number(p.verified_sales)>0)?['Most popular']:[])])}</div>
    {visible.length?cards(visible.slice(0,limit)):<div className="empty">No devices match this view. <Link href="/shop">Browse all iPhones</Link></div>}{visible.length>limit&&<button className="button outline load" onClick={()=>setLimit(limit+8)}>Load more</button>}</div></div>
   </section>}
   {page==='product'&&product&&<section className="wrap section"><Link className="text-link" href="/shop">Shop all iPhones</Link><div className="split detail"><button className={'detail-photo '+(zoom?'zoom':'')} aria-label="Toggle image zoom" onClick={()=>setZoom(!zoom)}><Photo p={photo&&product.images?.includes(photo)?{...product,image:photo}:product} demo={demo||Boolean(priceGuide)} eager/></button>
    <div>{(product.images?.length??0)>1&&<div className="product-gallery" role="group" aria-label="Product images">{[...new Set(product.images)].map((url,index)=><button type="button" key={url} aria-label={"Show product image "+(index+1)} aria-pressed={url===(photo&&product.images?.includes(photo)?photo:product.image)} onClick={()=>{setPhoto(url);setZoom(false);}}><Image src={url} alt="" width={64} height={64} unoptimized/></button>)}</div>}<span className="pill blue">{product.condition}</span><h1>{product.model}</h1><p className="large-price">{priceGuide?'From ':''}{money(product.price)} {product.original&&<del>{money(product.original)}</del>}</p>{priceGuide&&<p className="notice">You can add this listing to your bag at the guide price. Checkout opens when stock is published.</p>}{demo&&<p className="notice">Development listing. Images and stock are illustrative.</p>}
     <label>Product option<select value={product.id} onChange={e=>{setVariant(e.target.value);setCompatibility('');}}>{variants.map(p=><option value={p.id} key={p.id}>{[deviceOptions(p),p.condition,money(p.price)].filter(Boolean).join(' · ')}</option>)}</select></label>
     <p>{product.description}</p><dl className="specs">{[['Condition grade',product.grade??'See device details'],['Availability',priceGuide?'Guide listing':demo?'Preview stock':product.available?'In stock':'Sold out'],['Display',product.screen?product.screen+' inches':''],['Processor',product.chip],['Camera',product.camera],['Case size',product.watch_case_size],['Connectivity',product.connectivity],['Material',product.material],['Compatible models',product.compatibility?.join(', ')],...Object.entries(product.specifications??{}),['Battery health',product.battery===undefined?'See device details':product.battery+'%'],['Warranty',product.warranty?product.warranty+' months':'Ask about this device']].filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>

     {!!product.bundle_contents?.length&&<section><h3>What’s included</h3><ul>{product.bundle_contents.map(item=><li key={item.name}>{item.quantity} × {item.name}</li>)}</ul></section>}
     {!!product.compatibility?.length&&<label>Your device model<select value={compatibility} onChange={event=>setCompatibility(event.target.value)}><option value="">Choose your device</option>{product.compatibility.map(model=><option key={model}>{model}</option>)}</select></label>}
     {quantityLimit>1&&<label>Quantity<select value={selectedQuantity} onChange={event=>setQuantity(Number(event.target.value))}>{Array.from({length:quantityLimit},(_,index)=><option key={index+1}>{index+1}</option>)}</select></label>}
     <div className="buttons"><button className="button primary" disabled={!quantityLimit||Boolean(product.compatibility?.length&&!product.compatibility.includes(compatibility))} onClick={()=>add(product,selectedQuantity)}>Add to Bag</button>
      {canPurchase(product)&&(!product.compatibility?.length||product.compatibility.includes(compatibility))&&<Link className="button outline" href={'/checkout?device='+encodeURIComponent(product.id)}>Buy Now</Link>}
      {!product.available&&product.variant_id&&<button className="button outline" onClick={async()=>{try{setToast((await request('restock',{variant:product.variant_id})).message);}catch(error){setToast((error as Error).message);}}}>Notify me when in stock</button>}
      <button className="button outline" aria-pressed={saved.includes(product.slug)} onClick={()=>save(product.slug)}><Heart size={17}/> Save</button><button className="button outline" aria-pressed={compare.includes(product.id)} onClick={()=>compareDevice(product.id)}><GitCompare size={17}/> Compare</button><a className="text-link" href={whatsapp(product)}>WhatsApp enquiry</a>
     </div>
    </div></div>{compatibleAccessories.length>0&&<section><h2>Frequently bought together</h2>{cards(compatibleAccessories)}</section>}<h2>Verified customer reviews</h2>
    {product.reviews?.length?product.reviews.map((review,index)=><article className="panel" key={index}><strong>{review.rating} / 5</strong><p>{review.comment}</p></article>):<p>No verified reviews have been published.</p>}
    <h2>Related iPhones</h2>{cards(products.filter(p=>p.slug!==product.slug&&p.condition===product.condition).slice(0,4))}</section>}
   {page==='compare'&&<section className="wrap section"><h1>Compare iPhones</h1><label>Add a device<select value="" onChange={e=>{if(e.target.value)compareDevice(e.target.value);}}><option value="">Select an iPhone</option>{products.filter(p=>!compare.includes(p.id)).map(p=><option value={p.id} key={p.id}>{p.model} · {p.storage}GB · {p.condition}</option>)}</select></label>
    {compare.length>0&&<div className="table-scroll"><table><thead><tr><th>Specification</th>{compare.map(id=><th key={id}>{products.find(p=>p.id===id)?.model}<button className="icon" aria-label="Remove device" onClick={()=>compareDevice(id)}><X size={16}/></button></th>)}</tr></thead><tbody>{['price','storage','colour','condition','screen','chip','camera','battery','warranty'].map(key=><tr key={key}><th>{key}</th>{compare.map(id=>{const value=products.find(p=>p.id===id)?.[key as keyof Device];return <td key={id}>{key==='price'&&typeof value==='number'?money(value):String(value??'—')}</td>;})}</tr>)}</tbody></table></div>}
   </section>}
   {page==='cart'&&<section className="wrap section shopping-bag"><header className="shopping-bag-heading"><h1>Shopping bag</h1><Link className="text-link" href="/shop">Continue shopping</Link></header>{selected.length+missingItems.length>0?<div className="shopping-bag-layout"><div className="panel shopping-bag-items">{[...bagGroups.values()].map(([p,...units])=><div className="bag-row" key={p.id}><div className="bag-photo"><Photo p={p} demo={demo||Boolean(priceGuide)}/></div><div><Link href={'/product/'+p.slug}>{p.model}</Link><small>{[deviceOptions(p),p.condition].filter(Boolean).join(' · ')}</small>{bagGroupKey(p)!==p.id&&<div className="buttons bag-quantity">
 <button type="button" className="button outline" aria-label={'Decrease quantity of '+p.model} onClick={()=>changeList('cart',(units.at(-1)??p).id,false)}>−</button>
 <span aria-live="polite">Qty {units.length+1}</span>
 <button type="button" className="button outline" aria-label={'Increase quantity of '+p.model} disabled={!availableUnits(p).length} onClick={()=>add(p)}>+</button>
</div>}<small>{bagGroupKey(p)===p.id&&'Qty 1 · '}{priceGuide?'Guide listing':canPurchase(p)?'In stock':'Unavailable'}</small>{page==='cart'&&<div className="card-links"><button type="button" onClick={async()=>{if(await changeList('cart',p.id,false))setLater(items=>[...new Set([...items,p.id])]);}}>Save for later</button><button type="button" onClick={async()=>{if(saved.includes(p.slug)||await changeList('wishlist',p.slug,true))await changeList('cart',p.id,false);}}>Move to wishlist</button></div>}</div><strong>{money(p.price*(units.length+1))}</strong>{!checkoutDevice&&<button className="icon" aria-label={'Remove '+p.model} onClick={()=>changeList('cart',p.id,false)}><X size={18}/></button>}</div>)}{missingItems.map((id,index)=><div className="bag-row" key={id}><span>Item unavailable</span><button className="button outline" onClick={()=>changeList('cart',id,false)}>Remove unavailable item {index+1}</button></div>)}</div>
    <aside className="panel checkout-summary shopping-bag-summary" aria-labelledby="bag-summary-title">
     <h2 id="bag-summary-title">Bag summary</h2>
     <dl>
      <div><dt>Items in bag</dt><dd>{cart.length}</dd></div>
      <div><dt>{priceGuide?'Guide price subtotal':'Available items subtotal'}</dt><dd>{money(priceGuide?subtotal:checkoutSubtotal)}</dd></div>
      {purchasable.length>0&&!demo&&settings.delivery_fee!=null&&<>
       <div><dt>Estimated delivery</dt><dd>{money(settings.delivery_fee)}</dd></div>
       <div><dt>Available items with delivery</dt><dd>{money(checkoutSubtotal+settings.delivery_fee)}</dd></div>
      </>}
     </dl>
     {waitingForBag?<p role="status">{listSyncFailed?'Could not load your bag. Refresh to try again.':'Loading your bag…'}</p>:
      purchasable.length>10?<p className="notice">Checkout supports up to 10 items per order. Save the remaining items for later.</p>:
      unavailable?<><p className="notice">{priceGuide?'Checkout opens when stock is published.':'Remove unavailable items before paying.'}</p><button className="button primary full" disabled>Proceed to Payment</button></>:
      <Link className="button primary full" href="/checkout">Proceed to Payment</Link>}
     {purchasable.length>0&&<p className="muted">Delivery and discounts are calculated at checkout.</p>}
    </aside></div>:<div className="empty">{checkoutDevice?'This phone is currently unavailable. ':'Your bag is empty. '}<Link href="/shop">Shop iPhones</Link></div>}{page==='cart'&&later.some(id=>products.some(p=>p.id===id))&&<section><h2>Saved for later</h2>{products.filter(p=>later.includes(p.id)).map(p=><div className="bag-row" key={p.id}><span>{p.model} · {p.condition}</span><button className="button outline" disabled={!canAdd(p)} onClick={async()=>{if(await changeList('cart',p.id,true))setLater(items=>items.filter(id=>id!==p.id));}}>Add to bag</button><button className="button outline" onClick={()=>setLater(items=>items.filter(id=>id!==p.id))}>Remove</button></div>)}</section>}</section>}
   {page==='checkout'&&<section className="wrap section checkout-page">
    <div className="checkout-heading"><h1>Checkout</h1><Link className="text-link" href="/cart">Back to bag</Link></div>
    {waitingForBag?<p role="status">{listSyncFailed?'Could not load your bag. Refresh to try again.':'Loading your bag…'}</p>:
    !unavailable&&selected.length>0&&selected.length<=10&&connected?<Checkout ids={selected.map(p=>p.id)} subtotal={subtotal} settings={settings} paymentAvailable={paymentAvailable}
     items={<div className="checkout-items">{[...bagGroups.values()].map(([p,...units])=><div key={p.id} className="bag-row">
      <div className="bag-photo"><Photo p={p} demo={demo||Boolean(priceGuide)}/></div><div><strong>{p.model}</strong><small>{[deviceOptions(p),p.condition].filter(Boolean).join(' · ')}</small><small>Qty {units.length+1}</small></div>
      <strong>{money(p.price*(units.length+1))}</strong>
     </div>)}</div>}/>
    :<div className="empty">{unavailable?'Review your bag for unavailable items.':'There are no available items to pay for.'} <Link href="/cart">Back to bag</Link></div>}
   </section>}
   {['login','register','forgot-password','reset-password','account','orders','track','pay-order','payment-confirmation','payment-cancelled','payment-failed'].includes(page)&&<Customer page={page} returnToCheckout={query.get('next')==='checkout'} returnToPayment={query.get('next')==='pay-order'} checkoutDevice={query.get('device')??undefined} paymentReference={query.get('order')??undefined}/>}
   {page==='help'&&<section className="wrap section narrow"><h1>Help Centre</h1><div className="panel"><h2>Shopping and payment</h2><p><Link className="text-link" href="/register">Create an account</Link>, verify your email, and add an available phone to your shopping bag. Review delivery or collection at checkout and place your order. After automatic stock verification, pay through Payfast.</p><p><Link className="text-link" href="/orders">Track your orders</Link> in your account.</p><p><Link className="text-link" href="/returns">Returns and refunds</Link> ? <Link className="text-link" href="/warranty">Warranty</Link></p><p>Need help? <a className="text-link" href={whatsapp()}>WhatsApp 068 494 7164</a></p></div><CustomerSupport/><h2>Frequently asked questions</h2><FAQ/></section>}
   {['about','contact','faq','privacy','terms','returns','warranty'].includes(page)&&<section className="wrap section narrow"><h1>{{about:'About iNova Mobile',contact:'Contact us',faq:'Frequently asked questions',privacy:'Privacy policy',terms:'Terms and conditions',returns:'Returns and refunds',warranty:'Warranty policy'}[page]}</h1>{page==='about'&&<p>iNova Mobile is a South African online iPhone retailer offering brand-new and pre-owned devices, with delivery and collection options.</p>}{page==='contact'&&<p>Contact us on <a className="text-link" href={whatsapp()}>WhatsApp at 068 494 7164</a> for product assistance and order support.</p>}{page==='faq'&&<FAQ/>}{['privacy','terms','returns','warranty'].includes(page)&&<p className="policy">{settings[page as keyof Settings]||'Contact iNova Mobile for the current policy.'}</p>}</section>}
  </main>
  <footer><div className="wrap footer-grid"><div><Link href="/" className="logo"><span className="logo-mark"><Smartphone size={20}/></span> iNova Mobile</Link><p>Premium iPhones. Smart Prices.</p><a href={whatsapp()}>WhatsApp · 068 494 7164</a></div>{[['Shop',['Shop all','/shop'],['Your wishlist','/wishlist'],['Compare iPhones','/compare']],['Support',['About us','/about'],['Contact us','/contact'],['Track an order','/track'],['FAQs','/faq'],['Photo credits','/photo-credits']],['Policies',['Privacy','/privacy'],['Terms','/terms'],['Returns and refunds','/returns'],['Warranty','/warranty']]].map(([group,...links])=><div key={String(group)}><strong>{group}</strong>{links.map(item=><Link href={item[1]} key={item[1]}>{item[0]}</Link>)}</div>)}</div><div className="wrap footer-end">© {new Date().getFullYear()} iNova Mobile <span>South Africa · ZAR</span></div></footer>
  <a className="floating" aria-label="Contact iNova Mobile on WhatsApp" href={whatsapp()}><MessagesSquare size={24}/></a>{toast&&<div className="toast" role="status">{toast}</div>}
 </div>;
}
