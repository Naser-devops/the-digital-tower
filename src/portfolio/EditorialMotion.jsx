import gsap from 'gsap'
import {useGSAP} from '@gsap/react'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {SplitText} from 'gsap/SplitText'
import {Flip} from 'gsap/Flip'
import {choreograph} from '../exhibitions/folioMotion'

gsap.registerPlugin(useGSAP,ScrollTrigger,SplitText,Flip)

export default function EditorialMotion({scope}){
  useGSAP((_,contextSafe)=>{
    const nav=scope.current.querySelector('nav')
    const marker=document.createElement('span')
    marker.className='ed-nav-mark'
    marker.setAttribute('aria-hidden','true')
    const mark=contextSafe(event=>{
      const link=event.target.closest('a')
      if(!link||link===marker.parentElement)return
      const previous=marker.isConnected&&Flip.getState(marker)
      link.append(marker)
      if(previous)Flip.from(previous,{duration:.18,ease:'power2.out'})
    })
    function clear(){if(!nav.matches(':hover,:focus-within'))marker.remove()}
    nav.addEventListener('pointerover',mark)
    nav.addEventListener('focusin',mark)
    nav.addEventListener('pointerleave',clear)
    nav.addEventListener('focusout',clear)
    const heading=scope.current.querySelector('.ed-section-heading h2')
    const split=heading&&SplitText.create(heading,{type:'words',aria:'auto'})
    if(split)gsap.from(split.words,{y:7,stagger:.04,duration:.38,ease:'power2.out',scrollTrigger:{trigger:heading,start:'top 93%',once:true}})
    const stop=choreograph(scope.current,{parallax:true})
    return ()=>{
      stop()
      nav.removeEventListener('pointerover',mark)
      nav.removeEventListener('focusin',mark)
      nav.removeEventListener('pointerleave',clear)
      nav.removeEventListener('focusout',clear)
      marker.remove()
      split?.revert()
    }
  },{scope})
  return null
}
