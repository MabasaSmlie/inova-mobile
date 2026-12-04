import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={
 title:{default:'iNova Mobile | Premium iPhones. Smart Prices.',template:'%s | iNova Mobile'},
 description:'Shop brand-new and pre-owned iPhones in South Africa. Compare models and order from iNova Mobile.',
 openGraph:{type:'website',siteName:'iNova Mobile',title:'iNova Mobile',description:'Premium iPhones. Smart Prices.'}
};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en-ZA" data-scroll-behavior="smooth"><body>{children}</body></html>;
}