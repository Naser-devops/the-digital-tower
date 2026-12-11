import {useEffect,useRef,useState} from 'react'
import {appUrl} from '../paths'
import {ProjectImage} from '../portfolio/ProjectArtwork'
import {ProjectMedia} from '../portfolio/ProjectMedia'
import {projects,pathFor,exhibitionPath} from '../portfolio/catalog'
import {catalogue} from './showcaseCatalog'
import './reader.css'
import './art-direction.css'

export function ActionLink({children,...props}){
  return <a className="folio-action" {...props}>{children}<span aria-hidden="true">{props.download?'↓':'↗'}</span></a>
}

// Sections are numbered by CSS counters so the markup stays plain and readable without styles.
export function Notes({sections}){
  if(!sections)return null
  return <div className="folio-notes">{Object.entries(sections).map(([title,body])=>
    <section key={title} data-reveal><h2>{title}</h2><p>{body}</p></section>
  )}</div>
}

function Evidence({gallery}){
  const [index,setIndex]=useState(0),[zoom,setZoom]=useState(false)
  const viewer=useRef(null),trigger=useRef(null)
  const [file,caption]=gallery[index]
  useEffect(()=>{
    if(!zoom)return
    const node=viewer.current,origin=trigger.current
    node.showModal()
    return ()=>{node.close();origin?.focus({preventScroll:true})}
  },[zoom])
  function controls(){
    return <nav className="plate-controls" aria-label="Screenshot navigation">
      <button type="button" aria-label="Previous screenshot" disabled={index===0} onClick={()=>setIndex(index-1)}>←</button>
      <span>{index+1} / {gallery.length}</span>
      <button type="button" aria-label="Next screenshot" disabled={index===gallery.length-1} onClick={()=>setIndex(index+1)}>→</button>
    </nav>
  }
  return <section className="folio-evidence" aria-label="Application screenshots">
    <div className="plate-heading" data-reveal><div><p className="folio-label">Application screenshots</p><h2 aria-live="polite">{caption}</h2></div>{controls()}</div>
    <a href={appUrl('/portfolio/media/'+file)} ref={trigger} className="plate-image" data-mask onClick={event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
      event.preventDefault()
      setZoom(true)
    }} aria-label={'View full size — '+caption}>
      <ProjectMedia name={file} alt={caption} sizes="(max-width: 740px) 94vw, 1060px"/>
      <span>View full size <b aria-hidden="true">↗</b></span>
    </a>
    {zoom&&<dialog className="plate-viewer" aria-label="Full-size application screenshot" ref={viewer}
      onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();setZoom(false)}}}
      onCancel={event=>{event.preventDefault();event.stopPropagation();setZoom(false)}}>
      <div className="plate-toolbar"><span aria-live="polite">{caption}</span>{controls()}<button onClick={()=>setZoom(false)}>Close image ×</button></div>
      <div className="plate-scroll" tabIndex="0" aria-label="Full-resolution image"><img src={appUrl('/portfolio/media/'+file)} alt={caption}/></div>
    </dialog>}
  </section>
}

export function CaseStudy({id,entry,classic=false,choose}){
  const position=projects.findIndex(([key])=>key===id)
  const path=classic?pathFor:exhibitionPath
  // The catalogue already records each project's wing and domain; the facts strip only restates verified data.
  const [wing,domain]=catalogue[id].category.split(' / ')
  const number=String(position+1).padStart(2,'0'),total=String(projects.length).padStart(2,'0')
  return <div className="folio folio-study">
    <section className="folio-cover ex-intro">
      <div className="folio-cover-copy"><p className="folio-label">{wing}</p>
        <h1 id="ex-title">{entry.title}</h1><p className="folio-lead">{entry.summary}</p>
        <dl className="folio-facts">
          <div><dt>Index</dt><dd>{number}<span aria-hidden="true"> / </span><span className="visually-hidden"> of </span>{total}</dd></div>
          {domain&&<div><dt>Domain</dt><dd>{domain}</dd></div>}
          <div><dt>Built with</dt><dd>{entry.technologies.slice(0,3).join(' · ')}</dd></div>
        </dl>
        {entry.links?.map(([name,url])=><ActionLink key={url} href={url} target="_blank" rel="noreferrer">{name}</ActionLink>)}
      </div>
      <figure className="folio-art hero-image"><ProjectImage id={id} entry={entry} eager sizes="(max-width: 740px) 100vw, 52vw"/>
        <figcaption>{id==='project.Aurelis'?'Project cover':'Promotional artwork'}</figcaption></figure>
    </section>
    {entry.gallery&&<Evidence gallery={entry.gallery}/>}
    <div className="folio-ledger">
      <aside data-reveal><p className="folio-label">Technology</p>
        <ul className="folio-stack">{entry.technologies.map(t=><li key={t}>{t}</li>)}</ul></aside>
      <Notes sections={entry.sections}/>
    </div>
    <nav className="folio-adjacent" aria-label="Adjacent projects">{[-1,1].map(delta=>{
      const [key,record]=projects[(position+delta+projects.length)%projects.length]
      return <a key={key} data-reveal href={path(key)} onClick={choose?e=>choose(e,key):undefined}><small>{delta<0?'← Previous project':'Next project →'}</small><span>{record.title}</span></a>
    })}</nav>
  </div>
}
