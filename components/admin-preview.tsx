'use client';
import {useState} from 'react';
import Link from 'next/link';

export function AdminPreview(){
 const [status,setStatus]=useState('available');
 return <main className="wrap section narrow">
  <h1>Admin preview</h1>
  <p className="notice">Development preview. Changes apply to this sample device and reset when you reload the page.</p>
  <h2>Inventory</h2>
  <section className="panel">
   <h3>iPhone 13 ? 128GB ? Midnight</h3>
   <p>Pre-owned ? Sample device</p>
   <label>Stock status<select value={status} onChange={event=>setStatus(event.target.value)}>
    <option value="available">In stock</option>
    <option value="unavailable">Unavailable</option>
   </select></label>
   <p role="status">{status==='available'?'Available for sale':'Unavailable for sale'}</p>
  </section>
  <p><Link href="/admin">Return to admin sign-in</Link></p>
 </main>;
}
