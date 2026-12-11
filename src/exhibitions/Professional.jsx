import {appUrl} from '../paths'
import {entries,exhibitionPath} from '../portfolio/catalog'
import {ActionLink,Notes} from './CaseStudy'

const biography=entries['profile.Timeline']
const diagrams={
  'cloud.AWS':{label:'Request distribution',nodes:[['Traffic','Inbound requests'],['Application Load Balancer','Distribution'],['EC2 instances','Auto Scaling']],note:'Deployment spans two Availability Zones. Security groups and subnet boundaries restrict access.'},
  'engineering.API':{label:'Authenticated request path',nodes:[['API client','Request'],['Laravel Sanctum','Authentication'],['Role checks','Customer, company or administrator']],note:'The API and Blade interface support the same rental marketplace.'},
  'cloud.Monitoring':{label:'Scheduled report delivery',nodes:[['EventBridge','Schedule'],['Lambda','Report function'],['SNS','Delivery']],note:'CloudWatch Logs capture the failed and successful function runs.'},
  'security.Networking':{label:'Network segmentation',boundary:true,nodes:[['Public subnets','Public workloads'],['Security groups','Access controls'],['Private subnets','Private workloads']],note:'The high-availability project separates its public and private workloads within a VPC.'},
}

// A numbered route reads left to right on desktop and top to bottom on phones; the connectors are drawn by CSS.
function Diagram({spec}){
  return <figure className={'folio-diagram'+(spec.boundary?' is-boundary':'')}>
    <figcaption data-reveal>{spec.label}</figcaption>
    <ol className="folio-route" data-route>{spec.nodes.map(([label,note],index)=><li key={label}>
      <span className="route-index" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
      <strong>{label}</strong><small>{note}</small></li>)}</ol>
    <p data-reveal>{spec.note}</p>
  </figure>
}

export function Chronicle(){
  return <ol className="folio-chronicle" data-axis>{Object.entries(biography.sections).map(([name,text])=>{
    const [date,description]=text.split(' · ')
    return <li key={name} data-reveal><span className="chronicle-date">{date}</span><div><h2>{name}</h2><p>{description}</p></div></li>
  })}</ol>
}
export function Practice({label='Technical practice',items}){
  return <div className="folio-practice" data-reveal><p className="folio-label">{label}</p>
    <ul>{items.map(item=><li key={item}>{item}</li>)}</ul></div>
}
export function Credentials({entry}){
  return <ol className="folio-credentials">{entry.links.map(([name,url])=><li key={url} data-reveal>
    <div><p className="folio-label">Amazon Web Services</p><h2>{name}</h2><p>Course completion through Coursera</p></div>
    <ActionLink href={url} target="_blank" rel="noreferrer" aria-label={'Verify credential — '+name}>Verify credential</ActionLink>
  </li>)}</ol>
}
const labels={'profile.Timeline':'Professional biography','profile.Certificates':'Education & credentials','profile.CV':'Professional record','profile.Contact':'Correspondence','profile.Social':'Professional directory','cloud.AWS':'Infrastructure study','cloud.Monitoring':'Observability lab','engineering.API':'Engineering study','security.Networking':'Network engineering'}

export function Professional({id,entry,choose}){
  const internal=(key,title)=><ActionLink href={exhibitionPath(key)} onClick={e=>choose(e,key)}>{title}</ActionLink>
  const diagram=diagrams[id],links=entry?.links||[]
  const isContact=id==='profile.Contact'||id==='profile.Social'
  const sparse=!entry||entry.unpublished
  return <div className={'folio folio-professional '+(diagram?'is-technical':isContact?'is-contact':sparse?'is-unpublished':'is-personal')}>
    <section className="folio-mast ex-intro">
      <p className="folio-label">{labels[id]||'Exhibition'}</p><h1 id="ex-title">{entry?.title||'Exhibition unavailable'}</h1>
      <p className="folio-lead">{entry?.summary||(entry?'This exhibition is awaiting publication.':'This address does not match a published exhibition.')}</p>
      {id==='profile.CV'&&entry.download&&<ActionLink href={appUrl(entry.download)} download>Download CV</ActionLink>}
    </section>
    <div className="folio-detail">
    {sparse?<ActionLink href={appUrl('/work')} onClick={e=>choose(e,'work')}>Explore published work</ActionLink>
    :diagram?<><Diagram spec={diagram}/><Notes sections={entry.sections}/>{entry.technologies&&<Practice label="Technologies" items={entry.technologies}/>}
      <div className="folio-actions">
      {links.map(([name,url])=><ActionLink key={url} href={url} target="_blank" rel="noreferrer">{name}</ActionLink>)}
      {id==='engineering.API'&&internal('project.YallaCar','Read the Yalla Car case study')}
      {id==='security.Networking'&&internal('cloud.AWS','Explore the infrastructure project')}</div></>
    :id==='profile.Timeline'?<><Chronicle/><Practice items={biography.technologies}/><div className="folio-actions">{internal('profile.Certificates','View course credentials')}</div></>
    :id==='profile.Certificates'?<Credentials entry={entry}/>
    :id==='profile.CV'?<div className="folio-resume">
        <div className="resume-head" data-reveal><p className="folio-label">Résumé</p><h2>{biography.title}</h2><p>{biography.summary}</p></div>
        <div className="resume-body"><Chronicle/><Practice items={biography.technologies}/></div>
        <div className="folio-actions">{internal('profile.Contact','Contact Naser')}</div></div>
    :isContact?<div className="folio-address">{links.map(([name,url])=><a key={url} data-reveal href={url} target={url.startsWith('mailto:')?undefined:'_blank'} rel="noreferrer">
      <small>{name}</small><strong>{url.startsWith('mailto:')?url.slice(7):name==='GitHub'?'Naser-devops':'Naser Bader'}</strong><span aria-hidden="true">↗</span></a>)}</div>:null}
    </div>
  </div>
}
