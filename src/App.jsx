import {lazy,Suspense} from 'react'
import {appRoute} from './paths'
const Exhibition=lazy(()=>import('./exhibitions/Exhibition'))
const Landing=lazy(()=>import('./experience/Landing'))
const Classic=lazy(()=>import('./experience/Classic'))
const Diagnostic=import.meta.env.DEV ? lazy(()=>import('./diagnostics/Diagnostic')) : null

export default function App(){
  const route=appRoute(location.pathname)
  if(route==='/work')return <Suspense fallback={<main className="boot">Selected Work</main>}><Landing initialWork/></Suspense>
  if(route.startsWith('/exhibitions/'))return <Suspense fallback={null}><Exhibition id={route.slice(13)}/></Suspense>
  const Page=(route==='/classic'||route.startsWith('/classic/')) ? Classic : route==='/diagnostics' && Diagnostic ? Diagnostic : Landing
  return <Suspense fallback={<main aria-busy="true" className="boot">The Digital Tower</main>}><Page/></Suspense>
}
