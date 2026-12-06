import {useEffect,useRef} from 'react'

export function WalkControls({mode,near,controlsRef,onExit,lift}){
  const primary=useRef(null)
  useEffect(()=>{if(mode==='paused'||mode==='ready')primary.current?.focus()},[mode])
  const start=()=>controlsRef.current?.start(false)
  if(mode==='preparing')return <p className="walk-strip" role="status">Preparing movement…</p>
  if(mode==='walking')return <div className="walk-strip">
    {lift?<div className="lift-controls" aria-label="Panoramic elevator">
      <span role="status">{lift.direction>0?'↑ ':lift.direction<0?'↓ ':''}{lift.floor} · {({idle:'Ready',travel:'In transit',opening:'Opening',closing:'Closing',open:'Doors open'})[lift.phase]}</span>
      {lift.aboard?<details><summary aria-label="Choose elevator destination">Floors</summary><div aria-label="Destinations">{[1,2,3,4,5,6].map(n=><button key={n} aria-label={'Select floor '+n} onClick={()=>controlsRef.current?.choose('F0'+n)}>{String(n).padStart(2,'0')}</button>)}</div></details>:
        <button onClick={()=>controlsRef.current?.call()}>Call elevator <kbd>E</kbd></button>}
    </div>:near?<button onClick={()=>controlsRef.current?.exhibit()}>View {near} <kbd>E</kbd></button>:null}
    <div className="touch-walk">{[['Forward','KeyW'],['Back','KeyS']].map(([name,key])=><button key={key} aria-label={'Walk '+name.toLowerCase()} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controlsRef.current?.input(key,true)}} onPointerUp={()=>controlsRef.current?.input(key,false)} onLostPointerCapture={()=>controlsRef.current?.input(key,false)}>{name}</button>)}</div>
    <button className="mouse-lock" onClick={()=>controlsRef.current?.start(true)}>Mouse look</button>
    <button onClick={()=>controlsRef.current?.pause()}>Pause</button>
  </div>
  return <section className="arrival walk-menu">
    <p className="kicker">{mode==='paused'?'Exploration':'Ground floor'}</p><h1>{mode==='paused'?'Paused':'Reception'}</h1>
    <p className="walk-guide">WASD or ↑ ↓ to walk · Hold Shift to sprint · ← → to turn · Esc to pause</p>
    <p className="touch-guide">Drag to look. Hold Forward or Back to walk.</p>
    <button className="primary-action" ref={primary} disabled={mode==='preparing'} onClick={start}>{mode==='paused'?'Resume exploration':mode==='preparing'?'Preparing exploration':'Explore reception'}</button>
    <button className="text-action" onClick={onExit}>Return to exterior</button>
    {mode==='paused'&&<button className="text-action" onClick={()=>{controlsRef.current?.recover();controlsRef.current?.start(false)}}>Reset to reception</button>}
  </section>
}
