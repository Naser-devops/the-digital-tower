import gsap from 'gsap'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {SplitText} from 'gsap/SplitText'

gsap.registerPlugin(ScrollTrigger,SplitText)

export function choreograph(root,{scroller,parallax=false}={}){
  const media=gsap.matchMedia()
  media.add('(prefers-reduced-motion: no-preference)',()=>{
    const scroll=scroller?{scroller}:{}
    const edge=scroller?scroller.getBoundingClientRect().top+scroller.clientHeight:innerHeight
    const below=node=>node.getBoundingClientRect().top>=edge
    // Author the tweens synchronously. Their triggers and styles share the media context,
    // even when a fast jump passes the whole element between frames.
    function entrance(node,targets,from,to){
      if(!below(node))return
      gsap.fromTo(targets,from,{duration:.48,ease:'power3.out',...to,
        scrollTrigger:{...scroll,trigger:node,start:'top bottom',end:'bottom top',once:true,fastScrollEnd:true}})
    }
    for(const node of root.querySelectorAll('[data-reveal]')){
      entrance(node,node,{opacity:.88,y:9},{opacity:1,y:0,clearProps:'opacity,transform'})
    }
    for(const plate of root.querySelectorAll('[data-mask]')){
      entrance(plate,plate,{clipPath:'inset(0 0 4% 0)'},{clipPath:'inset(0)',clearProps:'clipPath'})
    }
    for(const heading of root.querySelectorAll('[data-split]')){
      if(!below(heading))continue
      const split=SplitText.create(heading,{type:'words',aria:'auto'})
      entrance(heading,split.words,{yPercent:10},{yPercent:0,stagger:.035,clearProps:'transform'})
    }
    for(const axis of root.querySelectorAll('[data-axis]')){
      gsap.fromTo(axis,{'--axis':.25},{'--axis':1,ease:'none',
        scrollTrigger:{...scroll,trigger:axis,start:'top 85%',end:'bottom 62%',scrub:.3}})
    }
    for(const route of root.querySelectorAll('[data-route]')){
      entrance(route,[...route.children],{'--link':.17,y:6},{'--link':1,y:0,stagger:.07,clearProps:'transform'})
    }
    if(parallax){
      for(const img of root.querySelectorAll('.ed-cover>img')){
        gsap.fromTo(img,{yPercent:-3,scale:1.08},{yPercent:3,scale:1.08,ease:'none',
          scrollTrigger:{...scroll,trigger:img.parentElement,start:'top bottom',end:'bottom top',scrub:true}})
      }
    }
    const refresh=requestAnimationFrame(()=>ScrollTrigger.refresh())
    return ()=>cancelAnimationFrame(refresh)
  },root)
  return ()=>media.revert()
}
