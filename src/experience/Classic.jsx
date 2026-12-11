import {lazy,Suspense,useEffect,useRef,useState} from 'react'
import {entries,projects,pathFor,home,workAt,metadata,exhibitionPath} from '../portfolio/catalog'
import {appUrl} from '../paths'
import {CaseStudy} from '../exhibitions/CaseStudy'
import {Chronicle,Practice,Credentials} from '../exhibitions/Professional'
import {catalogue} from '../exhibitions/showcaseCatalog'
import {ProjectMedia} from '../portfolio/ProjectMedia'
import {ProjectImage} from '../portfolio/ProjectArtwork'
import '../portfolio/editorial.css'
import '../portfolio/classic-art.css'

const Exhibition=lazy(()=>import('../exhibitions/Exhibition'))
const EditorialMotion=lazy(()=>import('../portfolio/EditorialMotion'))
const profile=entries['profile.Timeline']
const social=entries['profile.Social'].links,contact=entries['profile.Contact'].links[0][1]
const pad=value=>String(value).padStart(2,'0')
const expertise=[...new Set([...profile.technologies,...entries['engineering.API'].technologies,...entries['cloud.AWS'].technologies])]
function Arrow({diagonal=false}){return <span className="ed-arrow" aria-hidden="true">{diagonal?'↗':'→'}</span>}
function Header(){return <header className="ed-header"><a className="ed-brand" href={home}><img src={appUrl('/identity/nb.svg')} width="34" height="34" alt=""/><span>{profile.title}</span></a><nav aria-label="Portfolio"><a href={home+'#work'}>Work</a><a href={home+'#profile'}>Profile</a><a href={home+'#contact'}>Contact</a></nav><a className="tower-link" href={appUrl('/')}>Enter the tower <Arrow diagonal/></a></header>}
function Footer(){return <footer className="ed-footer" id="contact"><div className="ed-contact"><p className="ed-label"><span className="ed-rule"/>Contact</p><p className="ed-contact-lede">{entries['profile.Contact'].summary}</p><a className="email-link" href={contact}>{contact.slice(7)} <Arrow diagonal/></a></div><div className="ed-inline">{social.map(([label,url])=><a key={url} href={url}>{label} <Arrow diagonal/></a>)}</div></footer>}
function WorkIndex(){return <section className="ed-index" aria-labelledby="index-title"><div className="ed-index-title"><p className="ed-label"><span className="ed-rule"/>{pad(projects.length)} projects</p><h2 id="index-title" data-split>Project index</h2></div><div className="ed-index-list">{projects.map(([id,p],index)=>{const domain=catalogue[id].category.split(' / ')[1];return <a href={pathFor(id)} key={id} data-reveal><span className="ix-no">{pad(index+1)}</span><span className="ix-title">{p.title}</span><small className="ix-domain">{domain}</small><small className="ix-stack">{p.technologies?.slice(0,3).join(' / ')}</small><Arrow/></a>})}</div></section>}
function Studies({onExhibit}){return <ol className="ed-studies">{['cloud.AWS','cloud.Monitoring','security.Networking'].map((id,index)=><li key={id} data-reveal><span className="study-no" aria-hidden="true">{pad(index+1)}</span><h4><a href={exhibitionPath(id)} onClick={event=>onExhibit(event,id)}>{entries[id].title} <Arrow/></a></h4><p>{entries[id].summary}</p></li>)}</ol>}
function Profile({onExhibit}){return <section className="ed-profile" id="profile"><div className="ed-profile-title"><p className="ed-label"><span className="ed-rule"/>Background</p><h2 data-split>Profile</h2><p className="ed-profile-lede">{profile.summary}</p></div>
<div className="ed-profile-body folio">
<div className="ed-chapter"><h3>Experience &amp; education</h3><Chronicle/></div>
<div className="ed-chapter"><Practice label="Technical expertise" items={expertise}/></div>
<div className="ed-chapter"><h3>Course credentials</h3><Credentials entry={entries['profile.Certificates']}/></div>
<div className="ed-chapter"><h3>Cloud &amp; security</h3><Studies onExhibit={onExhibit}/></div>
</div></section>}
function Feature({id}){const p=entries[id],index=projects.findIndex(([key])=>key===id)+1,[wing,domain]=catalogue[id].category.split(' / ');return <a className="ed-feature" href={pathFor(id)} data-reveal><div className="ed-picture" data-mask><ProjectImage id={id} entry={p} sizes="(max-width: 740px) 94vw, 46vw" decorative/></div><p className="ed-feature-kicker"><span>{pad(index)}</span>{wing}{domain&&<> <i aria-hidden="true"/> {domain}</>}</p><div className="ed-feature-title"><h3>{p.title}</h3><Arrow diagonal/></div><p>{p.summary}</p></a>}
function Overview({onExhibit}){return <>
<section className="ed-hero"><div className="hero-type"><p className="ed-label"><span className="ed-rule"/>Portfolio</p><h1><span className="ed-given">{profile.title.split(' ')[0]}</span>{' '}<br/>{profile.title.split(' ')[1]}<em>.</em></h1><p className="ed-role">{profile.summary}</p><div className="ed-inline"><a className="ed-primary" href="#work">Selected work <span aria-hidden="true">↓</span></a><a className="ed-under" href={appUrl(entries['profile.CV'].download)} download>Download CV</a></div></div><a className="ed-cover" href={pathFor('project.Aurelis')}><ProjectMedia name="aurelis-cover" alt="Golden-hour waterfront villa from the Aurelis project" eager/><div className="ed-cover-caption"><span><small>Project spotlight</small><strong>Aurelis</strong></span><span className="cover-arrow"><Arrow diagonal/></span></div></a></section>
<section id="work" className="ed-work"><div className="ed-section-heading"><h2>Selected work<span>.</span></h2><a className="ed-under" href="#index-title">Full index ↓</a></div><div className="ed-features"><Feature id="project.YallaCar"/><Feature id="project.StackHouse"/></div></section><WorkIndex/><Profile onExhibit={onExhibit}/></>}
function Study({id,entry}){
  return <article className="classic-folio"><a className="folio-index" href={home+'#index-title'}>← Project index</a><CaseStudy id={id} entry={entry} classic/></article>
}
export default function Classic({path=location.pathname}){
 const scope=useRef(null),[motion,setMotion]=useState(false)
 const origin=useRef(null),[exhibition,setExhibition]=useState(null)
 function openExhibition(event,id){
  if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return
  event.preventDefault()
  origin.current={element:event.currentTarget,scroll:window.scrollY}
  setExhibition(id)
 }
 useEffect(()=>{
  if(exhibition||!origin.current)return
  const {element,scroll}=origin.current
  origin.current=null
  window.scrollTo({top:scroll,behavior:'instant'})
  element.focus({preventScroll:true})
 },[exhibition])
 useEffect(()=>{const preference=matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setMotion(!preference.matches);sync();preference.addEventListener('change',sync);return ()=>preference.removeEventListener('change',sync)},[])
 const route=path.replace(/\/$/,''),match=workAt(route)
 useEffect(()=>{document.title=metadata(route).title},[route])
 return <><div className="editorial" ref={scope}><a className="ed-skip" href="#ed-main">Skip to content</a><Header/><main id="ed-main">{route===home?<Overview onExhibit={openExhibition}/>:match?<Study id={match[0]} entry={match[1]}/>:<section className="ed-study"><h1>Project unavailable</h1><a href={home+'#index-title'}>Return to project index</a></section>}</main><Footer/>{motion&&<Suspense fallback={null}><EditorialMotion scope={scope}/></Suspense>}</div>{exhibition&&<Suspense fallback={null}><Exhibition id={exhibition} returnLabel="Return to profile" onClose={()=>setExhibition(null)}/></Suspense>}</>
}
