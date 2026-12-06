import {workForFloor} from '../exhibitions/showcaseCatalog'
import {entries,exhibitionPath} from '../portfolio/catalog'
import {useEffect,useRef} from 'react'

export default function FloorDirectory({levels,floor,open,progress,phase,paused,onToggle,onGo,onCancel,onExit,onPause,onWork}){
  const panel=useRef(null),trigger=useRef(null)
  useEffect(()=>{if(open)panel.current?.querySelector('[data-floor]')?.focus({preventScroll:true})},[open])
  function close(){onToggle(false);trigger.current?.focus()}
  return <nav className="floor-nav" aria-label="Architectural navigation" onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.stopPropagation();close()}
  }}>
    {progress?.id?<div className="route-status" aria-live="polite">
      <span>{progress.id} <i/> {paused?'Paused':phase==='entering'?'Approaching entrance':progress.stage}</span>
      <button onClick={onPause}>{paused?'Continue route':'Pause route'}</button>
      <button onClick={onCancel}>Cancel route</button>
    </div>:<>
      <button ref={trigger} className="directory-toggle" aria-expanded={open} aria-controls="floor-directory" onClick={()=>onToggle(!open)}>
        {phase==='reception'&&<span>{floor} <i/></span>} Directory <span aria-hidden="true">{open?'−':'+'}</span>
      </button>
      {progress?.message&&!open&&<small role="status">{progress.message}</small>}
      {open&&<section ref={panel} id="floor-directory" aria-label="Floor directory" className="directory-panel">
        <h2>Floor directory</h2>
        {levels.map(l=><button data-floor={l.id} key={l.id} style={{'--accent':l.accent}} onClick={()=>onGo(l.id)}>
          <span>{l.id.slice(1)}</span>{l.name}</button>)}
        {onWork&&<details className="directory-works"><summary>Project index</summary>
          <div className="floor-works">{levels.flatMap(l=>workForFloor(l.id)).map(id=><a key={id} href={exhibitionPath(id)} onClick={e=>onWork(id,e)}>{entries[id].title} <span aria-hidden="true">↗</span></a>)}</div>
        </details>}
        {phase==='reception'&&<button className="dir-back" onClick={onExit}>Return to exterior</button>}
      </section>}
    </>}
  </nav>
}
