import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={
 title:{default:'iNova Mobile | iPhones, Apple Watches and PlayStation',template:'%s | iNova Mobile'},
 description:'Shop brand-new and pre-owned iPhones, Apple Watches, PlayStation and accessories in South Africa.',
 openGraph:{type:'website',siteName:'iNova Mobile',title:'iNova Mobile',description:'Shop iPhones, Apple Watches, PlayStation and accessories.'}
};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en-ZA" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
