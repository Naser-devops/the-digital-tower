import {createNavigation} from '../navigation/controller'
import FloorDirectory from '../navigation/FloorDirectory'
import {readJSON} from '../tower/assets'
import {home as classicHome} from '../portfolio/catalog'
import {lazy,Suspense,Component,useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Canvas} from '@react-three/fiber'
import {AgXToneMapping,PCFShadowMap} from 'three'
import {TowerScene} from '../tower/TowerScene'
import {WalkControls} from '../player/WalkControls'
import {Header,Action} from '../ui/design'

import './release.css'
import {useReducedMotion} from '../ui/useReducedMotion'

const SelectedWork=lazy(()=>import('../exhibitions/Showcase').then(module=>({default:module.SelectedWork})))
const Exhibition=lazy(()=>import('../exhibitions/Exhibition'))

class SceneBoundary extends Component{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onError('The interactive scene could not start.')}
  render(){return this.state.failed?null:this.props.children}
}
export default function Landing({initialWork=false}){
  const [phase,setPhase]=useState('loading'),[status,setStatus]=useState('Loading architecture'),[failure,setFailure]=useState('')
  const [canEnter,setCanEnter]=useState(false)
  const button=useRef(null),controlsRef=useRef(null),restoreFocus=useRef(false)
  const stage=useRef(null),work=useRef(null),opening=useRef(false)
  const [workVisible,setWorkVisible]=useState(false),[workStarted,setWorkStarted]=useState(initialWork)
  const [browsing,setBrowsing]=useState(initialWork)
  const [categoryRequest,setCategoryRequest]=useState()
  const [exhibitOrigin,setExhibitOrigin]=useState(null)
  const fromGallery=exhibitOrigin==='gallery'
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>{
      setWorkVisible(entry.isIntersecting)
      if(entry.isIntersecting)setWorkStarted(true)
    },{rootMargin:'120px 0px'})
    observer.observe(work.current)
    return ()=>observer.disconnect()
  },[])
  const [exhibit,setExhibit]=useState(null),closingExhibition=useRef(false),exteriorTrigger=useRef(null)
  useLayoutEffect(()=>{
    if(exhibit||!closingExhibition.current)return
    closingExhibition.current=false
    const origin=exteriorTrigger.current
    exteriorTrigger.current=null
    if(!origin){controlsRef.current?.closeExhibition();return}
    window.scrollTo({top:origin.scroll,behavior:'instant'})
    origin.element.focus({preventScroll:true})
  },[exhibit])
  const [lift,setLift]=useState(null)
  const [mode,setMode]=useState('preparing'),[near,setNear]=useState('')
  const [quick,setQuick]=useState(false),[doorHover,setDoorHover]=useState(false)
  const reduced=useReducedMotion()
  const [progress,setProgress]=useState(null),[navigation]=useState(()=>createNavigation(setProgress))
  const [levels,setLevels]=useState([]),[directory,setDirectory]=useState(false)
  const [discovered,setDiscovered]=useState(null),[currentFloor,setCurrentFloor]=useState('F01')
  const [entryPaused,setEntryPaused]=useState(false)
  useEffect(()=>{let live=true;readJSON('geometry_resolved').then(g=>{if(live)setLevels(g.floor_levels)}).catch(()=>setFailure('The floor directory could not load.'));return ()=>{live=false}},[])
  function showWork(event,category='All'){
    if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return
    event.preventDefault()
    setCategoryRequest({category})
    setWorkStarted(true)
    work.current.focus({preventScroll:true})
    work.current.scrollIntoView({behavior:reduced?'instant':'smooth'})
  }
  async function openProject(event,id,origin='gallery'){
    if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return
    event.preventDefault()
    if(opening.current||exhibit)return
    const link=event.currentTarget
    exteriorTrigger.current={element:link,scroll:window.scrollY}
    opening.current=true
    setExhibitOrigin(origin)
    try{
      if(origin==='gallery'&&!reduced){
        const motion=await import('../exhibitions/showcaseMotion')
        await motion.cover(stage.current.parentElement,{art:link.querySelector('.work-art'),title:link.querySelector('h3')?.textContent})
      }
    }catch{/* The reader remains accessible without the image transfer. */}
    finally{setExhibit(id);opening.current=false}
  }
  function toggleDirectory(show){setDirectory(show)}
  function exit(){navigation.cancel();toggleDirectory(false);setEntryPaused(false);restoreFocus.current=true;setPhase('exterior');setMode('preparing');setNear('')}
  const visitFloor=useCallback(id=>{
    if(!navigation.begin(id,true))return
    setDirectory(false);setEntryPaused(false)
    if(phase==='exterior'){setQuick(true);setPhase('entering')}
    else controlsRef.current?.start(false)
  },[navigation,phase])
  const exterior=useCallback(()=>setPhase('exterior'),[])
  const approach=useCallback(()=>{setDirectory(false);setQuick(false);setPhase('entering')},[])
  const explore=()=>{toggleDirectory(false);setQuick(true);setPhase('entering')}
  const ready=useCallback(()=>setCanEnter(true),[])
  useLayoutEffect(()=>{
    if(phase==='exterior' && restoreFocus.current){
      restoreFocus.current=false
      button.current?.focus()
    }
  },[phase])
  const isInside=phase==='entering'||phase==='reception'
  useEffect(()=>{
    if(isInside)return
    const section=stage.current
    let away
    const update=()=>{
      const y=window.scrollY
      const next=y>3
      if(next!==away){away=next;setBrowsing(next)}
      section.style.setProperty('--tower-drift',reduced?'0px':`${Math.min(y*.12,innerHeight*.09)}px`)
    }
    const initial=requestAnimationFrame(update)
    window.addEventListener('scroll',update,{passive:true})
    window.addEventListener('resize',update)
    return ()=>{cancelAnimationFrame(initial);window.removeEventListener('scroll',update);window.removeEventListener('resize',update)}
  },[isInside,reduced])
  useLayoutEffect(()=>{
    if(initialWork||location.hash==='#work')work.current.scrollIntoView({behavior:'instant'})
  },[initialWork])
  useLayoutEffect(()=>{if(isInside)window.scrollTo({top:0,behavior:'instant'})},[isInside])
  useEffect(()=>{
    const lost=()=>setFailure('The graphics connection was interrupted.')
    const viewport=stage.current.querySelector('.viewport')
    viewport.addEventListener('webglcontextlost',lost,true)
    return ()=>viewport.removeEventListener('webglcontextlost',lost,true)
  },[])

  const count=Number(status.match(/^(\d+) of/)?.[1]??(status==='Loading architecture'?0:status===''?9:1))
  return <main className="release-page" data-inside={isInside} data-phase={phase} data-walk={mode}>
    <div className="release-stage" ref={stage}><section className={'experience phase-'+phase} data-walk={mode}>
    <div className="viewport" role="group" tabIndex={phase==='exterior'||phase==='reception'?0:-1} aria-label={isInside?"Tower interior. Use WASD to walk, hold Shift to sprint and use arrow keys to turn.":"Interactive tower. Drag or use arrow keys to orbit. Press Enter to walk through the entrance."}>
      <SceneBoundary onError={setFailure}><Canvas frameloop="demand" dpr={[1,1.5]} shadows={{type:PCFShadowMap}} camera={{near:.035,far:850}} gl={{powerPreference:'high-performance',antialias:true,toneMapping:AgXToneMapping,toneMappingExposure:2**.22}} fallback={<p className="unavailable">WebGL 2 is unavailable. <a href={classicHome}>Open Classic Portfolio</a></p>}>
        <TowerScene view={isInside?1:0} onStatus={setStatus} onError={setFailure} onReady={ready} onShell={exterior} experience={{phase,exteriorPaused:!!exhibit||browsing,reduced,entryPaused,quick,canEnter,onEnter:approach,onHover:setDoorHover,onPhase:setPhase,controlsRef,onExhibit:setExhibit,onMode:setMode,onNear:setNear,onLift:setLift,onFloor:visitFloor,onDiscover:setDiscovered,levels,onFloorChange:setCurrentFloor,navigation}}/>
      </Canvas></SceneBoundary>
    </div>
    <div className="veil" aria-hidden="true"/>
    <div className="floor-arrival-veil" data-preparing={Boolean(progress?.id)} aria-hidden="true"/>
    <Header/>
    {!isInside && <section className="hero-copy" aria-labelledby="title">
      <h1 id="title" aria-label="The Digital Tower"><span className="article">The</span><span>Digital</span><span>Tower</span></h1>
      <p className="tagline">Beyond Code. Inside My World.</p>
      <div className="release-actions">{failure ? <p role="alert">{failure} <a href={classicHome}>Open Classic Portfolio</a></p> :
      !canEnter ? <div className="loading" role="status"><span>{count===9?'Preparing entrance':'Loading architecture'}</span><progress aria-label="Visual assets prepared" max="9" value={count}/><span>{count} / 9</span></div> :
      <Action ref={button} onClick={explore}><span>Enter the Tower</span><span className="explore-arrow" aria-hidden="true">↗</span></Action>}
      <a href="#work" className="view-work" onClick={showWork}>View My Work <span aria-hidden="true">↓</span></a></div>
    </section>}
    {phase==='exterior'&&<span className="scroll-cue">Scroll to explore</span>}
    {phase==='exterior' && <span className="orbit-hint">{doorHover?'Walk through entrance':discovered?levels.find(l=>l.id===discovered)?.name:'Drag to orbit'}</span>}

    {!progress?.id && phase==='entering' && !quick && !reduced && <button className="skip-entry text-action" onClick={()=>setQuick(true)}>Skip approach</button>}
    {exhibit&&<Suspense fallback={null}><Exhibition id={exhibit} fromGallery={fromGallery} galleryOrigin={()=>exteriorTrigger.current?.element.querySelector('.work-art')} returnLabel={exhibitOrigin==='directory'?'Return to floor directory':undefined} onClose={()=>{closingExhibition.current=true;setExhibitOrigin(null);setExhibit(null)}}/></Suspense>}
    {phase==='reception' && !exhibit && <WalkControls lift={lift} mode={mode} near={near} controlsRef={controlsRef} onExit={exit}/>}
    {(!exhibit||exhibitOrigin==='directory')&&canEnter&&levels.length>0&&(phase!=='entering'||progress?.id)&&<FloorDirectory onWork={phase==='exterior'?(id,event)=>openProject(event,id,'directory'):undefined} levels={levels} floor={currentFloor} open={directory} progress={progress} phase={phase} paused={phase==='entering'?entryPaused:mode==='paused'} onToggle={toggleDirectory} onGo={visitFloor} onExit={exit}
      onPause={()=>{if(phase==='entering')setEntryPaused(p=>!p);else if(mode==='paused')controlsRef.current?.start(false);else controlsRef.current?.pause()}}
      onCancel={()=>{if(phase==='entering')exit();else{navigation.cancel();controlsRef.current?.focus()}}}/>}
    {failure&&isInside&&<p className="unavailable" role="alert">{failure} <a href={classicHome}>Open Classic Portfolio</a></p>}
    </section></div>
    <section id="work" className="release-work-section" ref={work} tabIndex={-1} aria-label="Selected Work" hidden={isInside}>
      {workStarted&&<Suspense fallback={<p role="status">Loading selected work</p>}>
        <SelectedWork choose={openProject} embedded categoryRequest={categoryRequest} visible={workVisible&&!isInside&&!exhibit}/>
      </Suspense>}
      <footer className="release-gallery-footer">
        <a href="#" onClick={event=>{
          event.preventDefault()
          button.current?.focus({preventScroll:true})
          window.scrollTo({top:0,behavior:reduced?'instant':'smooth'})
        }}>↑ Return to tower</a>
        <a href={classicHome}>Classic Portfolio ↗</a>
      </footer>
    </section>
  </main>
}

