import Link from 'next/link';
import credits from '@/lib/photo-credits.json';

export const metadata={title:'Photo credits'};

export default function PhotoCredits(){
 return <main className="wrap section narrow">
  <Link className="text-link" href="/shop">Back to the shop</Link>
  <h1>Photo credits</h1>
  <p>Catalogue reference photos sourced from Wikimedia Commons were resized and converted to WebP.</p>
  <p>Some catalogue listings use labelled illustrations, including iPhone XR, PlayStation hardware, chargers, cables and other accessories. Product photos uploaded by the store take priority.</p>
  <ul>{Object.values(credits).map(photo=><li key={photo.source}>
   <a href={photo.source}>{photo.title}</a> by {photo.author}{' ? '}
   {photo.licenseUrl?<a href={photo.licenseUrl}>{photo.license}</a>:photo.license}
  </li>)}</ul>
 </main>;
}
