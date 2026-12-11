import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useReducedMotion} from '../ui/useReducedMotion'
import {CaseStudy} from './CaseStudy'
import {Professional} from './Professional'
import {appUrl} from '../paths'
import {exhibitionPath} from '../portfolio/catalog'
import {SelectedWork} from './Showcase'
import {catalogue} from './showcaseCatalog'
import entries from './registry.json'
import './exhibition.css'
import './showcase.css'

export default function Exhibition({id:initial,onClose,fromGallery=false,galleryOrigin,returnLabel}){
  const [id,setId]=useState(initial)
  const reduced=useReducedMotion()
  const isWork=id==='work',project=Object.hasOwn(catalogue,id)?catalogue[id]:null
  const entry=Object.hasOwn(entries,id)?entries[id]:null
  const dialog=useRef(null),close=useRef(null),transition=useRef(null),closing=useRef(false)
  useLayoutEffect(()=>{
    const el=dialog.current
    el.showModal();close.current.focus({preventScroll:true})
    return ()=>el.close()
  },[])
  useLayoutEffect(()=>{
    const el=dialog.current
    if(!isWork)el.scrollTop=0
    close.current.focus({preventScroll:true})
  },[id,isWork])
  useLayoutEffect(()=>{
    const el=dialog.current
    if(reduced)return
    let active=true,dispose
    import('./showcaseMotion').then(module=>{if(active){if(isWork)module.release(el);else dispose=module.introduce(el,transition.current)}})
    return ()=>{active=false;dispose?.()}
  },[id,project,isWork,reduced])
  function choose(event,key){
    if(closing.current){event.preventDefault();return}
    if(!onClose||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    transition.current=event.currentTarget.querySelector(".work-art")?.getBoundingClientRect()||null
    setId(key)
  }
  function leave(){
    if(!onClose){location.assign(appUrl('/'));return}
    if(closing.current)return
    const art=fromGallery&&galleryOrigin?.()
    if(!art||matchMedia('(prefers-reduced-motion: reduce)').matches){onClose();return}
    closing.current=true
    import('./showcaseMotion').then(module=>module.returnToCover(dialog.current,art)).catch(()=>{}).finally(onClose)
  }
  useEffect(()=>{
    if(onClose||!entry)return
    const previous=document.title
    document.title=entry.title+' — The Digital Tower'
    return ()=>{document.title=previous}
  },[entry,onClose])
  return <dialog ref={dialog} className={'exhibition showcase'+(isWork?'':' reader-host')+(project?' is-study':'')} data-project={project?.style} style={{'--ex-accent':'var(--accent-champagne)'}} aria-labelledby="ex-title" onKeyDown={e=>{if(e.key==='Tab'){
      const nodes=[...dialog.current.querySelectorAll('button:not(:disabled),a[href]')].filter(node=>node.getClientRects().length),first=nodes[0],last=nodes.at(-1)
      if((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last)){
        e.preventDefault();(e.shiftKey?last:first).focus()
      }
    }
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();leave()}}} onCancel={e=>{e.preventDefault();leave()}}>
    <article><header><span>NB <i/> The Digital Tower</span>{initial==='work'&&project&&<button className="gallery-return" onClick={()=>{setId('work')}}>← Selected Work</button>}<button ref={close} onClick={leave}>{returnLabel||(fromGallery?'Return to Selected Work':onClose?'Close exhibition':'Return to tower')} <b aria-hidden="true">×</b></button></header>
    {isWork?<SelectedWork choose={choose}/>:<>
    {project?<CaseStudy key={id} id={id} entry={entry} choose={choose}/>:<Professional id={id} entry={entry} choose={choose}/>}
    {onClose&&entry&&<div className="folio-permalink"><a href={exhibitionPath(id)} target="_blank" rel="noreferrer">Direct link to this exhibition ↗</a></div>}
    </>}
    </article></dialog>
}
