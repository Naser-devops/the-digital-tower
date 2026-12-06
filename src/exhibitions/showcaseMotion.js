import gsap from 'gsap'
import {Flip} from 'gsap/Flip'
import {SplitText} from 'gsap/SplitText'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {choreograph} from './folioMotion'

gsap.registerPlugin(Flip,SplitText,ScrollTrigger)
export const measure=node=>node&&Flip.getState(node)
export function move(state){
  Flip.from(state,{targets:'.work-marker',duration:.55,ease:'power4.out'})
}

// A champagne disc follows the mouse over project links. Touch and keyboard users never see it.
export function cursor(root,node){
  if(!node)return
  gsap.set(node,{xPercent:-50,yPercent:-50,scale:0})
  const x=gsap.quickTo(node,'x',{duration:.5,ease:'power3'}),y=gsap.quickTo(node,'y',{duration:.5,ease:'power3'})
  let shown=false,pointer=null
  const scroll=root.closest('dialog')||window
  const show=on=>{
    if(on===shown)return
    shown=on
    gsap.to(node,{scale:on?1:0,duration:on?.55:.3,ease:on?'back.out(1.8)':'power2.in',overwrite:'auto'})
    if(on)root.dataset.cursor='on';else delete root.dataset.cursor
  }
  const track=event=>{
    if(event.pointerType!=='mouse')return
    if(!pointer)gsap.set(node,{x:event.clientX,y:event.clientY})
    else{x(event.clientX);y(event.clientY)}
    pointer=[event.clientX,event.clientY]
    show(Boolean(event.target.closest?.('.work-project')))
  }
  const leave=()=>{pointer=null;show(false)}
  const reposition=()=>{
    if(pointer&&shown)show(Boolean(document.elementFromPoint(...pointer)?.closest('.work-project')))
  }
  root.addEventListener('pointermove',track);root.addEventListener('pointerleave',leave)
  scroll.addEventListener('scroll',reposition,{passive:true})
  return ()=>{
    root.removeEventListener('pointermove',track);root.removeEventListener('pointerleave',leave)
    scroll.removeEventListener('scroll',reposition)
    gsap.killTweensOf(node);delete root.dataset.cursor
  }
}


let pending

export async function cover(root,{art,title}){
  const source=art?.querySelector('img')
  if(!source?.complete)return
  const rect=art.getBoundingClientRect(),picture=document.createElement('img')
  picture.src=source.currentSrc||source.src
  picture.alt=''
  await picture.decode().catch(()=>{})
  if(!art.isConnected)return
  const veil=document.createElement('div'),heading=document.createElement('p')
  veil.className='work-veil'
  veil.setAttribute('aria-hidden','true')
  heading.className='work-veil-title'
  heading.textContent=title
  veil.append(picture,heading)
  root.append(veil)
  gsap.set(veil,{left:rect.left,top:rect.top,width:rect.width,height:rect.height})
  gsap.set(heading,{opacity:0,y:18})
  return new Promise(resolve=>{
    gsap.timeline({onComplete:()=>{
      pending={veil,timeout:setTimeout(release,2000)}
      resolve()
    }})
      .to(veil,{left:0,top:0,width:document.documentElement.clientWidth,height:innerHeight,duration:.76,ease:'power4.inOut'})
      .to(heading,{opacity:1,y:0,duration:.46,ease:'power3.out'},.32)
  })
}

export function release(dialog){
  const current=pending
  pending=null
  if(!current)return false
  clearTimeout(current.timeout)
  const {veil}=current
  if(dialog)dialog.append(veil)
  const wipe=gsap.timeline({onComplete:()=>veil.remove()})
  wipe.to(veil.querySelector('.work-veil-title'),{opacity:0,duration:.14})
      .to(veil,{clipPath:'inset(0 0 100% 0)',duration:.54,ease:'power4.inOut'})
  return true
}

export function revealWorkHeading(heading){
  const context=gsap.context(()=>{
    gsap.from(heading.querySelector('em'),{
      yPercent:13,duration:.6,ease:'power3.out',clearProps:'transform',
      scrollTrigger:{trigger:heading,scroller:heading.closest('dialog')||window,start:'top 87%',once:true}
    })
  },heading)
  return ()=>context.revert()
}

export function introduce(dialog,entryRect){
  const carried=release(dialog)
  const title=dialog.querySelector('.ex-intro h1')
  if(!title)return
  const hero=title.closest('.ex-intro')
  const split=SplitText.create(title,{type:'words',aria:'auto'})
  let stop
  const context=gsap.context(()=>{
    if(!carried&&entryRect){
      const bounds=hero.getBoundingClientRect()
      const left=Math.max(0,entryRect.left-bounds.left)
      const right=Math.max(0,bounds.right-entryRect.right)
      const top=Math.min(bounds.height*.58,Math.max(0,entryRect.top-bounds.top))
      gsap.fromTo(hero,{clipPath:`inset(${top}px ${right}px 12% ${left}px)`},{
        clipPath:'inset(0px 0px 0% 0px)',duration:.72,ease:'power4.inOut',clearProps:'clipPath'
      })
    }else if(!carried){
      gsap.fromTo(hero,{clipPath:'inset(0 0 24% 0)'},{clipPath:'inset(0 0 0% 0)',duration:.56,ease:'power3.out',clearProps:'clipPath'})
    }
    gsap.from(split.words,{y:12,opacity:.68,duration:.52,stagger:.046,ease:'power3.out',clearProps:'transform,opacity'})
    const image=hero.querySelector('.hero-image img')
    if(image)gsap.fromTo(image,{scale:1},{scale:1.035,scrollTrigger:{scroller:dialog,trigger:hero,start:'top top',end:'bottom top',scrub:true}})
    for(const section of dialog.querySelectorAll('.ex-section')){
      gsap.from(section.querySelector('h2'),{x:-9,duration:.48,ease:'power2.out',scrollTrigger:{scroller:dialog,trigger:section,start:'top 90%',once:true}})
    }
    stop=choreograph(dialog,{scroller:dialog})
  },dialog)
  return ()=>{context.revert();split.revert();stop?.()}
}

export function returnToCover(dialog,art){
  const source=art.querySelector('img')
  if(!source?.complete)return
  const box=art.getBoundingClientRect()
  const veil=document.createElement('div'),picture=document.createElement('img')
  veil.className='work-veil'
  veil.setAttribute('aria-hidden','true')
  picture.src=source.currentSrc||source.src
  picture.alt=''
  veil.append(picture)
  dialog.append(veil)
  dialog.dataset.closing='true'
  gsap.set(veil,{left:0,top:0,width:dialog.clientWidth,height:dialog.clientHeight,clipPath:'inset(48% 0% 48% 0%)'})
  return new Promise(resolve=>{
    gsap.timeline({onComplete:()=>{veil.remove();resolve()}})
      .to(veil,{clipPath:'inset(0% 0% 0% 0%)',duration:.24,ease:'power2.out'})
      .add(()=>{dialog.dataset.returning='true'})
      .to(veil,{left:box.left,top:box.top,width:box.width,height:box.height,duration:.56,ease:'power4.inOut'})
  })
}
