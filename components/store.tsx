'use client';
import {useEffect,useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Heart,Search,ShoppingBag,Moon,Sun,Menu,X,Smartphone,ShieldCheck,Truck,MessagesSquare,GitCompare} from 'lucide-react';
import {motion} from 'framer-motion';
import {money,whatsapp,type Device} from '@/lib/catalog';
import photoCredits from '@/lib/photo-credits.json';
import {Checkout,Customer,FormBox,request} from './workflows';

const nav=[['Shop by Model','/#models'],['All iPhones','/shop'],['Brand-New','/brand-new'],['Pre-Owned','/pre-owned'],['Daily Deals','/daily-deals'],['Special Offers','/offers'],['New Arrivals','/new-arrivals'],['Compare iPhones','/compare'],['Track Order','/track'],['Help Centre','/help']];
const priceBands=[
 {key:'under-3000',label:'Under R3,000',min:0,max:3000},
 {key:'3000-5000',label:'R3,000 to R5,000',min:3000,max:5000},
 {key:'5000-8000',label:'R5,000 to R8,000',min:5000,max:8000},
 {key:'8000-12000',label:'R8,000 to R12,000',min:8000,max:12000},
 {key:'over-12000',label:'Above R12,000',min:12000,max:Infinity}
];
const titles:Record<string,string>={shop:'Shop All iPhones','brand-new':'Brand-New iPhones','pre-owned':'Pre-Owned iPhones',offers:'Special Offers','daily-deals':'Daily Deals','new-arrivals':'New Arrivals',wishlist:'Your wishlist'};
const art:Record<string,string>={'iphone-13':'13','iphone-15':'15','iphone-14-pro':'14-pro','iphone-16':'16'};
type Settings={announcement?:string;banner_title?:string;banner_text?:string;delivery_fee?:number|null;collection_address?:string;privacy?:string;terms?:string;returns?:string;warranty?:string};
type Props={page:string;slug?:string;products:Device[];demo:boolean;priceGuide?:boolean;connected:boolean;settings:Settings;paymentAvailable?:boolean;deals?:{promotion_name:string;discount_code:string;end_date:string}[]};
const questions=[
 ['What is the difference between brand-new and pre-owned?','A pre-owned device listing shows its available battery health and device condition.'],
 ['Can I collect my order?','Choose collection during checkout when it is available. Your order status shows the collection instructions.'],
 ['Can I order through WhatsApp?','Yes. Open a product enquiry to share the model, storage, condition, colour and price with our team.'],
 ['How do I track my order?','Use the private tracking key supplied at checkout or sign in to view your order history.']
];
function FAQ(){return <div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;}
function Photo({p,demo,eager=false}:{p:Device;demo:boolean;eager?:boolean}){
 const conditionKey=p.slug+(p.condition==='Brand-new'?'-new':'-used');
 const photoKey=Object.hasOwn(photoCredits,conditionKey)?conditionKey:p.slug;
 const reference=demo&&Object.hasOwn(photoCredits,photoKey);
 const previewImage=reference?'/catalogue/'+photoKey+'.webp':art[p.slug]?'/devices-'+art[p.slug]+'.jpg':'';
 const src=p.image||(demo?previewImage:'');
 return src?<Image src={src} width={450} height={450} loading={eager?"eager":"lazy"} unoptimized className={!p.image&&reference?'reference-photo':undefined} alt={p.model+(demo?(reference?' reference photo':' illustration'):'')}/>:<Smartphone size={66} strokeWidth={1}/>;
}
function useLocal<T,>(name:string,initial:T){
 const [value,setValue]=useState(initial);
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{queueMicrotask(()=>{try{const raw=localStorage.getItem(name);if(raw)setValue(JSON.parse(raw));}catch{}setLoaded(true);});},[name]);
 useEffect(()=>{if(loaded)localStorage.setItem(name,JSON.stringify(value));},[name,value,loaded]);
 return [value,setValue] as const;
}

export default function Store({page,slug,products,demo,priceGuide,connected,settings,paymentAvailable,deals=[]}:Props){
 const router=useRouter();
 const query=useSearchParams();
 const [guestCart,setGuestCart]=useLocal<string[]>('inova-cart',[]);
 const [guestSaved,setGuestSaved]=useLocal<string[]>('inova-wishlist-slugs',[]);
 const [accountLists,setAccountLists]=useState<{cart:string[];saved:string[]}|null>(null);
 const cart=accountLists?.cart??guestCart;
 const saved=accountLists?.saved??guestSaved;
 useEffect(()=>{
  if(!connected)return;
  let alive=true;
  const read=(name:string):string[]=>{try{const value=JSON.parse(localStorage.getItem(name)??'[]');return Array.isArray(value)?value.filter(item=>typeof item==='string'):[];}catch{return [];}};
  request('lists',{cart:[...new Set(read('inova-cart'))].filter(id=>/^[a-f0-9-]{36}$/.test(id)).slice(0,100),saved:[...new Set(read('inova-wishlist-slugs'))].slice(0,100)}).then(result=>{
   if(!alive)return;
   setAccountLists(result);setGuestCart([]);setGuestSaved([]);
  }).catch(()=>{});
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
 const [zoom,setZoom]=useState(false);
 const [photo,setPhoto]=useState('');
 const [toast,setToast]=useState('');
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),2500);return()=>clearTimeout(timer);},[toast]);
 async function changeList(list:'cart'|'wishlist',key:string,add:boolean){
  const update=(items:string[])=>add?(items.includes(key)?items:[...items,key]):items.filter(item=>item!==key);
  if(accountLists){
   try{await request('list-change',{list,key,add});}
   catch(error){setToast((error as Error).message);return false;}
   const field=list==='cart'?'cart':'saved';
   setAccountLists(previous=>previous?{...previous,[field]:update(previous[field])}:previous);
  }else if(list==='cart'){setGuestCart(update);}
  else{setGuestSaved(update);}
  return true;
 }
 async function add(p:Device,buy=false){
  if(!await changeList('cart',p.id,true))return;
  setToast(p.model+' added to your bag');if(buy)router.push(demo?'/demo-checkout':'/checkout');
 }
 function save(slug:string){void changeList('wishlist',slug,!saved.includes(slug));}
 function compareDevice(id:string){if(compare.includes(id))setCompare(compare.filter(x=>x!==id));else if(compare.length<3)setCompare([...compare,id]);else setToast('Choose up to three devices.');}
 const selected=products.filter(p=>cart.includes(p.id));
 const subtotal=selected.reduce((sum,p)=>sum+p.price,0);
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
 const priceBand=priceBands.find(band=>band.key===query.get('price'));
 const visible=products.filter(p=>
  (page!=='brand-new'||p.condition==='Brand-new')&&(page!=='pre-owned'||p.condition==='Pre-owned')&&(page!=='wishlist'||saved.includes(p.slug))&&
  (page!=='offers'||(p.original??0)>p.price)&&(page!=='new-arrivals'||(p.available&&(demo||p.new_arrival)))&&(!priceBand||((priceBand.key==='over-12000'?p.price>priceBand.min:p.price>=priceBand.min)&&(priceBand.key==='8000-12000'?p.price<=priceBand.max:p.price<priceBand.max)))&&[p.model,p.colour,p.condition,p.storage+'GB'].join(' ').toLowerCase().includes(search.trim().toLowerCase())&&
  ['model','storage','colour','condition'].every(key=>!filter[key]||String(p[key as keyof Device])===filter[key])&&
  (!filter.availability||p.available===(filter.availability==='In stock'))&&(!filter.max||p.price<=Number(filter.max))&&(!filter.battery||(p.battery??0)>=Number(filter.battery))
 ).filter((p,index,list)=>page!=='wishlist'||list.findIndex(item=>item.slug===p.slug)===index).sort((a,b)=>filter.sort==='Lowest price'?a.price-b.price:filter.sort==='Highest price'?b.price-a.price:filter.sort==='Newest arrivals'?newestFirst(a,b):filter.sort==='Most popular'?mostPopularFirst(a,b):0);
 function options(key:string,label:string,choices:string[]){
  return <select key={key} aria-label={label} value={filter[key]||''} onChange={e=>{setFilter({...filter,[key]:e.target.value});setLimit(8);}}><option value="">{label}</option>{[...new Set(choices)].map(value=><option key={value}>{value}</option>)}</select>;
 }
 function cards(items:Device[]){
  return <div className="cards">{items.map(p=><article className="card" key={p.id}>
   <div className="card-media"><span className={'pill '+(p.condition==='Brand-new'?'blue':'')}>{p.condition}</span><button className="icon favourite" aria-label="Toggle wishlist" aria-pressed={saved.includes(p.slug)} onClick={()=>save(p.slug)}><Heart size={18} fill={saved.includes(p.slug)?'currentColor':'none'}/></button>
   <Link aria-label={'View '+p.model} href={'/product/'+p.slug+'?device='+p.id}><Photo p={p} demo={demo||Boolean(priceGuide)}/></Link></div>
   <div className="card-info"><Link className="product-title" href={'/product/'+p.slug+'?device='+p.id}>{p.model}</Link><p>{p.storage}GB · {p.colour}{p.battery!==undefined?' · '+p.battery+'% battery':''}</p>
   <div className="card-price"><strong>{priceGuide?'From ':''}{money(p.price)}</strong>{p.original&&<del>{money(p.original)}</del>}<small>{priceGuide?'Check availability':demo?'Preview stock':p.available?'In stock':'Sold out'}</small></div>
   {priceGuide?<div className="card-links"><a href={whatsapp(p)}>Enquire on WhatsApp</a></div>:<><button className="button primary full" disabled={!p.available} onClick={()=>add(p)}><ShoppingBag size={16}/> Add to Bag</button><div className="card-links"><button disabled={!p.available} onClick={()=>add(p,true)}>Buy now</button><a href={whatsapp(p)}>Enquire</a></div></>}</div>
  </article>)}</div>;
 }
 return <>
  <div className="announcement"><span className="signal"/>{settings.announcement||'Premium iPhones. Smart Prices.'}<span className="announce-divider"/><a href={whatsapp()}>Chat with us on WhatsApp</a></div>
  <header className="header"><div className="wrap header-inner">
   <Link href="/" className="logo"><span className="logo-mark"><Smartphone size={20}/></span><span>iNova <b>Mobile</b></span></Link>
   <form action="/shop" className="retail-search" role="search"><input type="search" name="q" list="iphone-search-models" aria-label="Search products" placeholder="Search iPhone models" defaultValue={query.get('q')??''}/><button className="icon" type="submit" aria-label="Search"><Search size={20}/></button><datalist id="iphone-search-models">{[...new Set(products.map(device=>device.model))].map(model=><option value={model} key={model}/>)}</datalist></form>
   <div className="actions"><div className="retail-account-links"><Link href="/login">Log in</Link><Link href="/register">Register</Link><Link href="/account">My Account</Link><Link href="/orders">My Orders</Link></div><Link href="/wishlist" className="icon optional" aria-label="Wishlist"><Heart size={20}/></Link><Link href="/cart" className="icon bag" aria-label="Shopping bag"><ShoppingBag size={20}/><span>{cart.length}</span></Link><button className="icon" aria-label="Toggle colour theme" onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button><button className="icon menu-button" aria-label="Toggle menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
  </div><nav className={menu?'wrap nav retail-nav open':'wrap nav retail-nav'} aria-label="Main navigation">{nav.map(([label,href])=><Link className={href==='/'+page?'active':''} key={href} href={href} onClick={()=>setMenu(false)}>{label}</Link>)}<div className="mobile-account-links"><Link href="/login">Log in</Link><Link href="/register">Register</Link><Link href="/account">My Account</Link><Link href="/orders">My Orders</Link><Link href="/wishlist">Wishlist</Link></div></nav></header>
  <main>
   {page==='home'&&<>
    <section className="wrap hero" aria-label="Store promotions"><motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} className="hero-copy"><span className="eyebrow"><span className="signal"/> PREMIUM IPHONES. SMART PRICES.</span><h1>{banner&&settings.banner_title?settings.banner_title:<>Your Dream iPhone.<br/><em>Your Budget.</em></>}</h1><p>{banner&&settings.banner_text?settings.banner_text:'Shop affordable brand-new and pre-owned iPhones at iNova Mobile.'}</p>
     {offer&&<div className="hero-price">{demo&&<small>Development catalogue</small>}<span>iPhone 13 from <strong>{money(offer.price)}</strong></span></div>}
     <div className="buttons"><Link className="button primary" href="/shop">Shop Now</Link><Link className="button ghost" href="/offers">View Special Offers</Link></div>
     <a className="hero-chat" href={whatsapp()}><MessagesSquare size={17}/> Contact Us on WhatsApp</a>
    {settings.banner_title&&<div className="buttons banner-switch" aria-label="Promotion slides"><button type="button" className="button ghost" aria-pressed={banner===0} onClick={()=>setBanner(0)}>Shop iPhones</button><button type="button" className="button ghost" aria-pressed={banner===1} onClick={()=>setBanner(1)}>Current promotion</button></div>}
    </motion.div></section>
    <section className="wrap trust" aria-label="Shopping at iNova Mobile">
     <div><ShieldCheck/><span><strong>Secure checkout</strong><small>Payfast when enabled</small></span></div><div><Truck/><span><strong>Delivery & collection</strong><small>Choose at checkout</small></span></div><div><Smartphone/><span><strong>Device condition</strong><small>See details before you buy</small></span></div><div><MessagesSquare/><span><strong>Customer support</strong><small>Chat with us on WhatsApp</small></span></div>
    </section>
    <section className="wrap section featured"><div className="section-top"><div><div className="kicker">THE INOVA EDIT</div><h2>Featured iPhones</h2></div><Link href="/shop" className="text-link">View all iPhones</Link></div>{featured.length?cards(featured):<p>No featured devices are listed yet.</p>}</section>
    <section className="wrap section" id="models"><h2>Shop by Model</h2><div className="retail-chips">{[...new Set(products.map(device=>device.model))].map(model=><Link className="button outline" key={model} href={'/shop?q='+encodeURIComponent(model)}>{model}</Link>)}</div></section>
    <section className="wrap section"><h2>Shop by Price</h2><div className="retail-chips">{priceBands.map(band=><Link className="button outline" key={band.key} href={'/shop?price='+band.key}>{band.label}</Link>)}</div></section>
    <section className="wrap section"><h2>Shop by category</h2><div className="categories"><Link href="/brand-new"><Smartphone/><h3>Brand-new iPhones</h3><p>Explore our brand-new range.</p></Link><Link href="/pre-owned"><ShieldCheck/><h3>Pre-owned iPhones</h3><p>Compare condition and battery health.</p></Link><Link href="/offers"><ShoppingBag/><h3>Special offers</h3><p>See current discounts.</p></Link></div></section>
    {deals.length>0&&<section className="wrap section"><h2>Daily Deals</h2><Link className="text-link" href="/daily-deals">See current deal codes and expiry dates</Link></section>}
    {newArrivals.length>0&&<section className="wrap section"><h2>New arrivals</h2>{cards(uniqueModels(newArrivals))}</section>}
    {popular.length>0&&<section className="wrap section"><h2>Popular iPhones</h2>{cards(uniqueModels(popular))}</section>}
    {recommended.length>0&&<section className="wrap section"><h2>Recommended for you</h2>{cards(recommended)}</section>}
    {reviews.length>0&&<section className="wrap section"><h2>Verified Customer Reviews</h2><div className="cards">{reviews.map(p=><article className="panel" key={p.slug}><Link className="text-link" href={'/product/'+p.slug}>{p.model}</Link><p>{p.reviews?.[0]?.rating} / 5</p><p>{p.reviews?.[0]?.comment}</p></article>)}</div></section>}
    {recent.some(slug=>products.some(product=>product.slug===slug))&&<section className="wrap section"><h2>Recently viewed</h2>{cards(recent.flatMap(slug=>products.find(product=>product.slug===slug)??[]).slice(0,4))}</section>}
    <section className="wrap section split"><div><h2>Frequently asked questions</h2><p><Link className="text-link" href="/help">Visit the Help Centre</Link></p><FAQ/></div><div><h2>Get updates</h2><p>Sign up for stock updates and offers from iNova Mobile.</p><FormBox action="newsletter" fields={[['email','Email address','email']]} label="Subscribe"/></div></section>
   </>}
   {page==='daily-deals'&&<section className="wrap section narrow"><h1>Daily Deals</h1>{deals.length?deals.map(deal=><article className="panel" key={deal.discount_code}><h2>{deal.promotion_name}</h2><p>Use code <strong>{deal.discount_code}</strong> at checkout on eligible devices. Ends <time dateTime={deal.end_date}>{new Date(deal.end_date).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})}</time>.</p></article>):<p>No Daily Deals are active right now. <Link className="text-link" href="/offers">See Special Offers</Link></p>}</section>}
   {titles[page]&&page!=='daily-deals'&&<section className="wrap section"><h1>{titles[page]}</h1>{priceBand&&<p>{priceBand.label} ? <Link className="text-link" href="/shop">Clear price range</Link></p>}{priceGuide&&<p className="notice">Starting prices. Ask us on WhatsApp to confirm availability and the final price.</p>}{demo&&<p className="notice">Development catalogue. Prices and stock are for preview purposes.</p>}
    <div className={page==='wishlist'?'':'catalogue-layout'}>{page!=='wishlist'&&<aside className="filters" id="filters"><button type="button" className="button outline filter-toggle" aria-expanded={filtersOpen} aria-controls="catalogue-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>Filters</button><div id="catalogue-filters" className={filtersOpen?'filter-controls open':'filter-controls'}><label className="search"><Search size={18}/><input aria-label="Search iPhones" placeholder="Search iPhones" value={search} onChange={e=>{setSearch(e.target.value);setLimit(8);}}/></label><div className="filter-row">
     {options('model','Model',products.map(p=>p.model))}{options('storage','Storage (GB)',products.map(p=>String(p.storage)))}{options('colour','Colour',products.map(p=>p.colour))}{options('condition','Condition',['Brand-new','Pre-owned'])}{connected&&!priceGuide&&options('availability','Availability',['In stock','Sold out'])}
     <input type="number" min="0" aria-label="Maximum price" placeholder="Max price (R)" value={filter.max||''} onChange={e=>setFilter({...filter,max:e.target.value})}/><input type="number" min="0" max="100" aria-label="Minimum battery health" placeholder="Min battery %" value={filter.battery||''} onChange={e=>setFilter({...filter,battery:e.target.value})}/>{options('sort','Sort by',['Lowest price','Highest price','Newest arrivals',...(products.some(p=>Number(p.verified_sales)>0)?['Most popular']:[])])}
    </div></div></aside>}<div className="catalogue-results"><p className="muted">{visible.length} {visible.length===1?'device':'devices'}</p>
    {visible.length?cards(visible.slice(0,limit)):<div className="empty">No devices match this view. <Link href="/shop">Browse all iPhones</Link></div>}{visible.length>limit&&<button className="button outline load" onClick={()=>setLimit(limit+8)}>Load more</button>}</div></div>
   </section>}
   {page==='product'&&product&&<section className="wrap section"><Link className="text-link" href="/shop">Shop all iPhones</Link><div className="split detail"><button className={'detail-photo '+(zoom?'zoom':'')} aria-label="Toggle image zoom" onClick={()=>setZoom(!zoom)}><Photo p={photo&&product.images?.includes(photo)?{...product,image:photo}:product} demo={demo||Boolean(priceGuide)} eager/></button>
    <div>{(product.images?.length??0)>1&&<div className="buttons" aria-label="Product images">{product.images?.map((url,index)=><button className="button outline" key={url} onClick={()=>{setPhoto(url);setZoom(false);}}>Image {index+1}</button>)}</div>}<span className="pill blue">{product.condition}</span><h1>{product.model}</h1><p className="large-price">{priceGuide?'From ':''}{money(product.price)} {product.original&&<del>{money(product.original)}</del>}</p>{priceGuide&&<p className="notice">Guide price. Photos show the model as a reference. Contact us to confirm the device, colour and final price.</p>}{demo&&<p className="notice">Development listing. Images and stock are illustrative.</p>}
     <label>Device option<select value={product.id} onChange={e=>setVariant(e.target.value)}>{variants.map(p=><option value={p.id} key={p.id}>{p.storage}GB · {p.colour} · {p.condition} · {money(p.price)}</option>)}</select></label>
     <p>{product.description}</p><dl className="specs">{[['Condition grade',product.grade??'See device details'],['Availability',priceGuide?'Check availability':demo?'Preview stock':product.available?'In stock':'Sold out'],['Display',product.screen+' inches'],['Processor',product.chip],['Camera',product.camera],['Battery health',product.battery===undefined?'See device details':product.battery+'%'],['Warranty',product.warranty?product.warranty+' months':'Ask about this device']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
     <div className="buttons">{!priceGuide&&<><button className="button primary" disabled={!product.available} onClick={()=>add(product,true)}>Buy Now</button><button className="button outline" disabled={!product.available} onClick={()=>add(product)}>Add to Bag</button></>}<button className="button outline" aria-pressed={saved.includes(product.slug)} onClick={()=>save(product.slug)}><Heart size={17}/> Save</button><button className="button outline" aria-pressed={compare.includes(product.id)} onClick={()=>compareDevice(product.id)}><GitCompare size={17}/> Compare</button><a className="text-link" href={whatsapp(product)}>Enquire via WhatsApp</a></div>
    </div></div><h2>Verified customer reviews</h2>
    {product.reviews?.length?product.reviews.map((review,index)=><article className="panel" key={index}><strong>{review.rating} / 5</strong><p>{review.comment}</p></article>):<p>No verified reviews have been published.</p>}
    <h2>Related iPhones</h2>{cards(products.filter(p=>p.slug!==product.slug&&p.condition===product.condition).slice(0,4))}</section>}
   {page==='compare'&&<section className="wrap section"><h1>Compare iPhones</h1><label>Add a device<select value="" onChange={e=>{if(e.target.value)compareDevice(e.target.value);}}><option value="">Select an iPhone</option>{products.filter(p=>!compare.includes(p.id)).map(p=><option value={p.id} key={p.id}>{p.model} · {p.storage}GB · {p.condition}</option>)}</select></label>
    {compare.length>0&&<div className="table-scroll"><table><thead><tr><th>Specification</th>{compare.map(id=><th key={id}>{products.find(p=>p.id===id)?.model}<button className="icon" aria-label="Remove device" onClick={()=>compareDevice(id)}><X size={16}/></button></th>)}</tr></thead><tbody>{['price','storage','colour','condition','screen','chip','camera','battery','warranty'].map(key=><tr key={key}><th>{key}</th>{compare.map(id=>{const value=products.find(p=>p.id===id)?.[key as keyof Device];return <td key={id}>{key==='price'&&typeof value==='number'?money(value):String(value??'—')}</td>;})}</tr>)}</tbody></table></div>}
   </section>}
   {(page==='cart'||page==='checkout')&&<section className="wrap section"><h1>{page==='cart'?'Shopping bag':'Checkout'}</h1>{selected.length?<div className="split"><div className="panel">{selected.map(p=><div className="bag-row" key={p.id}><div className="bag-photo"><Photo p={p} demo={demo}/></div><div><Link href={'/product/'+p.slug}>{p.model}</Link><small>{p.storage}GB · {p.colour} · {p.condition}</small><small>Qty 1 · {p.available?'In stock':'Unavailable'}</small>{page==='cart'&&<div className="card-links"><button type="button" onClick={async()=>{if(await changeList('cart',p.id,false))setLater(items=>[...new Set([...items,p.id])]);}}>Save for later</button><button type="button" onClick={async()=>{if(saved.includes(p.slug)||await changeList('wishlist',p.slug,true))await changeList('cart',p.id,false);}}>Move to wishlist</button></div>}</div><strong>{money(p.price)}</strong><button className="icon" aria-label={'Remove '+p.model} onClick={()=>changeList('cart',p.id,false)}><X size={18}/></button></div>)}<div className="bag-row"><strong>Subtotal</strong><strong>{money(subtotal)}</strong></div><Link className="text-link" href="/shop">Continue shopping</Link></div>
    {page==='cart'?<div className="panel"><p>Delivery and discounts are calculated at checkout.</p><Link className="button primary" href="/checkout">Proceed to checkout</Link>{demo&&<p><Link className="text-link" href="/demo-checkout">Try demo checkout</Link></p>}</div>:paymentAvailable?<Checkout ids={selected.map(p=>p.id)} subtotal={subtotal} settings={settings} demo={demo} clear={()=>setGuestCart([])}/>:<div className="panel"><h2>Online payment unavailable</h2><p>Please try again later. Your devices will stay in your shopping bag.</p></div>}</div>:<div className="empty">Your bag is empty. <Link href="/shop">Shop iPhones</Link></div>}{page==='cart'&&later.some(id=>products.some(p=>p.id===id))&&<section><h2>Saved for later</h2>{products.filter(p=>later.includes(p.id)).map(p=><div className="bag-row" key={p.id}><span>{p.model} · {p.condition}</span><button className="button outline" disabled={!p.available} onClick={async()=>{if(await changeList('cart',p.id,true))setLater(items=>items.filter(id=>id!==p.id));}}>Add to bag</button><button className="button outline" onClick={()=>setLater(items=>items.filter(id=>id!==p.id))}>Remove</button></div>)}</section>}</section>}
   {['login','register','forgot-password','reset-password','account','orders','track','pay-order','payment-confirmation','payment-cancelled','payment-failed'].includes(page)&&<Customer page={page} returnToCheckout={query.get('next')==='checkout'} returnToPayment={query.get('next')==='pay-order'}/>}
   {page==='help'&&<section className="wrap section narrow"><h1>Help Centre</h1><div className="panel"><h2>Shopping and payment</h2><p><Link className="text-link" href="/register">Create an account</Link>, verify your email, and add an available phone to your shopping bag. Review delivery or collection at checkout, place your order, then continue to Payfast.</p><p><Link className="text-link" href="/orders">Track your orders</Link> in your account.</p><p><Link className="text-link" href="/returns">Returns and refunds</Link> ? <Link className="text-link" href="/warranty">Warranty</Link></p><p>Need help? <a className="text-link" href={whatsapp()}>WhatsApp 068 494 7164</a></p></div><h2>Frequently asked questions</h2><FAQ/></section>}
   {['about','contact','faq','privacy','terms','returns','warranty'].includes(page)&&<section className="wrap section narrow"><h1>{{about:'About iNova Mobile',contact:'Contact us',faq:'Frequently asked questions',privacy:'Privacy policy',terms:'Terms and conditions',returns:'Returns and refunds',warranty:'Warranty policy'}[page]}</h1>{page==='about'&&<p>iNova Mobile is a South African online iPhone retailer offering brand-new and pre-owned devices, with delivery and collection options.</p>}{page==='contact'&&<p>Contact us on <a className="text-link" href={whatsapp()}>WhatsApp at 068 494 7164</a> for product assistance and order support.</p>}{page==='faq'&&<FAQ/>}{['privacy','terms','returns','warranty'].includes(page)&&<p className="policy">{settings[page as keyof Settings]||'Contact iNova Mobile for the current policy.'}</p>}</section>}
  </main>
  <footer><div className="wrap footer-grid"><div><Link href="/" className="logo"><span className="logo-mark"><Smartphone size={20}/></span> iNova Mobile</Link><p>Premium iPhones. Smart Prices.</p><a href={whatsapp()}>WhatsApp · 068 494 7164</a></div>{[['Shop',['Shop all','/shop'],['Your wishlist','/wishlist'],['Compare iPhones','/compare']],['Support',['About us','/about'],['Contact us','/contact'],['Track an order','/track'],['FAQs','/faq'],['Photo credits','/photo-credits']],['Policies',['Privacy','/privacy'],['Terms','/terms'],['Returns and refunds','/returns'],['Warranty','/warranty']]].map(([group,...links])=><div key={String(group)}><strong>{group}</strong>{links.map(item=><Link href={item[1]} key={item[1]}>{item[0]}</Link>)}</div>)}</div><div className="wrap footer-end">© {new Date().getFullYear()} iNova Mobile <span>South Africa · ZAR</span></div></footer>
  <a className="floating" aria-label="Contact iNova Mobile on WhatsApp" href={whatsapp()}><MessagesSquare size={24}/></a>{toast&&<div className="toast" role="status">{toast}</div>}
 </>;
}
