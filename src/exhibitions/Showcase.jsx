import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {projects,catalogue} from './showcaseCatalog'
import {ProjectImage} from '../portfolio/ProjectArtwork'
import {exhibitionPath} from '../portfolio/catalog'
import {useReducedMotion} from '../ui/useReducedMotion'
import './release-gallery.css'

const categories=['All','Creative Studio','Engineering Lab']

export function SelectedWork({choose,embedded=false,categoryRequest,visible=true}){
  const [choice,setChoice]=useState({category:'All'})
  const category=choice.request===categoryRequest?choice.category:categoryRequest?.category||'All'
  const root=useRef(null),canvas=useRef(null),cursor=useRef(null),marker=useRef(null)
  const motion=useRef(null),previous=useRef(null)
  const reduced=useReducedMotion()

  useEffect(()=>{
    if(reduced||!visible)return
    const gallery=root.current
    let live=true,dispose,stopCursor
    import('./galleryGL').then(module=>{if(live)dispose=module.attachGallery(gallery,canvas.current)}).catch(()=>{})
    import('./showcaseMotion').then(module=>{
      if(live){motion.current=module;stopCursor=module.cursor(gallery,cursor.current)}
    }).catch(()=>{})
    return ()=>{live=false;dispose?.();stopCursor?.();motion.current=null}
  },[reduced,visible])

  useLayoutEffect(()=>{
    if(previous.current)motion.current?.move(previous.current)
    previous.current=null
  },[category])

  useEffect(()=>{
    if(reduced)return
    const heading=root.current.querySelector('.release-work-heading')
    let live=true,dispose
    import('./showcaseMotion').then(module=>{
      if(live)dispose=module.revealWorkHeading(heading)
    }).catch(()=>{})
    return ()=>{live=false;dispose?.()}
  },[reduced])

  function filter(next){
    if(next===category)return
    previous.current=motion.current?.measure(marker.current)
    setChoice({request:categoryRequest,category:next})
  }

  const filtered=projects.filter(([id])=>category==='All'||catalogue[id].category.startsWith(category))
  return <section className="release-work" ref={root}>
    {!reduced&&visible&&<canvas ref={canvas} className="gallery-gl" aria-hidden="true"/>}
    {!reduced&&visible&&<div className="work-cursor" ref={cursor} aria-hidden="true">View</div>}
    <div className="release-work-heading">
      <div>
        {embedded?<h2 id="work-title">Selected <em>Work.</em></h2>:<h1 id="ex-title">Selected <em>Work.</em></h1>}
      </div>
      <p>Creative development and engineering. Explore the work behind each cover.</p>
    </div>
    <nav className="release-filters" aria-label="Project categories">{categories.map(name=><button key={name}
      aria-pressed={name===category} onClick={()=>filter(name)}>
      {name}{name===category&&<i className="work-marker" ref={marker} data-flip-id="selected-work-marker"/>}
    </button>)}</nav>
    <ol className="release-work-grid">{filtered.map(([id,entry])=><li key={id}>
      <a className="work-project" data-work-id={id} href={exhibitionPath(id)} onClick={event=>choose(event,id)}>
        <div className="work-art"><ProjectImage id={id} entry={entry} sizes="(max-width: 680px) 94vw, 45vw" eager decorative/></div>
        <div className="release-work-credit"><div><h3>{entry.title}</h3><p>{catalogue[id].category}</p></div><span aria-hidden="true">↗</span></div>
      </a>
    </li>)}</ol>
  </section>
}
