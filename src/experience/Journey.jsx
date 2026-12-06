import {useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {MathUtils,Vector3} from 'three'
import {approach,captureApproach,follow,preparePath,smooth} from './cameraPath'

function lens(camera,size,fov,x=0,y=0){
  camera.fov=fov
  camera.near=.035
  if(x||y)camera.setViewOffset(size.width,size.height,x*size.width,y*size.height,size.width,size.height)
  else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}
function updateDoors(leaves,open){
  for(const leaf of leaves)leaf.node.position.copy(leaf.start).addScaledVector(leaf.delta,open)
}
function refreshShadow(gl){gl.shadowMap.needsUpdate=true}

export default function Journey({phase,reduced,entryPaused,paths,contract,models,onPhase,mixLights,quick,exteriorPaused=false}){
  const {camera,size,invalidate,gl}=useThree()
  const orbit=useRef(null),clock=useRef(null),lastExterior=useRef(null)
  const [reveal,enter]=useMemo(()=>['cinematic.reveal','cinematic.enter'].map(id=>preparePath(paths.paths.find(p=>p.id===id))),[paths])
    const forwardEntry=useMemo(()=>preparePath({
    ...enter,control_points:enter.control_points.map(p=>({...p,look_at:[p.position[0],p.position[1]+.03,p.position[2]-5]}))
  }),[enter])
  const events=useMemo(()=>Object.fromEntries(enter.events.map(e=>[e.event,enter.points[e.at_control_point].distance/enter.distance])),[enter])
  const leaves=useMemo(()=>contract.entry_doors.flatMap(d=>[d.node,d.collider].map(name=>{
    const node=models.map(m=>m.scene.getObjectByName(name)).find(Boolean)
    return node&&{node,start:new Vector3(...d.closed_local),delta:new Vector3(...d.open_delta)}
  })).filter(Boolean),[contract,models])
  const end=reveal.points.at(-1)
  const mobile=size.width<740
  const heroFov=mobile?64:40
  const enterFov=MathUtils.radToDeg(2*Math.atan(Math.tan(MathUtils.degToRad(enter.horizontal_fov_degrees)/2)/Math.min(1.65,size.width/size.height)))
  const outside=phase!=='entering'&&phase!=='reception'

  useLayoutEffect(()=>{
    if(outside)lens(camera,size,heroFov,mobile?0:-.178,mobile?.115:-.008)
    else if(phase==='reception')lens(camera,size,enterFov)
    invalidate()
  },[camera,size,outside,phase,invalidate,heroFov,enterFov,mobile])
  useLayoutEffect(()=>{
    clock.current={elapsed:0,walk:0,door:0,open:0,crossed:false,shot:null}
    if(phase==='entering'){
      lastExterior.current={position:camera.position.clone(),rotation:camera.quaternion.clone()}
      clock.current.shot=captureApproach(camera,end.target,enter.points[0])
    }else if(outside){

      mixLights(0)
      if(phase==='exterior')refreshShadow(gl)
      if(lastExterior.current){camera.position.copy(lastExterior.current.position);camera.quaternion.copy(lastExterior.current.rotation)}
      else {camera.position.set(25.5,9.8,36.5);camera.lookAt(end.target)}
    }else follow(camera,forwardEntry,1)
    invalidate()
  },[phase,outside,camera,enter,forwardEntry,end,invalidate,gl,mixLights])

  useLayoutEffect(()=>{if(outside)updateDoors(leaves,0)},[outside,leaves])
  useEffect(()=>{if(!entryPaused)invalidate()},[entryPaused,invalidate])
  useFrame((_,dt)=>{
    const s=clock.current
    const delta=Math.min(dt,.10)
    if(entryPaused||phase!=='entering'||leaves.length!==4)return
    const shot=s.shot
    if(!quick && !reduced && s.elapsed<shot.duration){
      s.elapsed=Math.min(shot.duration,s.elapsed+delta)
      const t=s.elapsed/shot.duration,p=smooth(t)
      approach(camera,shot,t)
      lens(camera,size,MathUtils.lerp(shot.fov,enterFov,p),shot.offsetX*(1-p),shot.offsetY*(1-p))
      mixLights(p*.65)
      invalidate()
      return
    }
    // Ease the dolly to rest at both ends. Distance-based sampling keeps the
    // authored stair points and avoids sudden speed changes at short segments.
    s.walk=reduced||quick?1:Math.min(1,s.walk+delta/enter.duration_seconds)
    let distance=smooth(s.walk)
    if(distance>=events['request entrance opening']){
      s.door+=delta
      const open=reduced||quick?1:smooth(Math.min(1,s.door/2.05))
      updateDoors(leaves,open)
      if(s.open!==open){
        if(!s.open)performance.mark('entry-doors-opening')
        if(open===1){performance.mark('entry-doors-clear');refreshShadow(gl)}
        s.open=open
      }
    }
    if(distance>=events['wait for clear doorway']&&s.open<1){
      s.walk-=delta/enter.duration_seconds
      distance=events['wait for clear doorway']
    }
    if(!s.crossed&&distance>=events['threshold crossed']){
      s.crossed=true
      performance.mark('entry-threshold')
    }
    lens(camera,size,enterFov)
    mixLights(.65+.35*smooth(distance))
    follow(camera,forwardEntry,distance,true)
    if(distance===1){performance.mark('reception-arrival');onPhase('reception')}
    else invalidate()
  })
  useLayoutEffect(()=>{
    const control=orbit.current
    if(!exteriorPaused||!control)return
    const position=camera.position.clone(),orientation=camera.quaternion.clone()
    control.enableDamping=false
    control.update()
    camera.position.copy(position)
    camera.quaternion.copy(orientation)
    control.enableDamping=true
    invalidate()
  },[camera,exteriorPaused,invalidate])

  useEffect(()=>{
    if(phase!=='exterior')return
    const surface=gl.domElement.closest('.viewport')
    const key=e=>{
      if(exteriorPaused||!orbit.current||!['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault()
      orbit.current.setAzimuthalAngle(orbit.current.getAzimuthalAngle()+(e.key==='ArrowLeft'?-.075:.075))
      orbit.current.update()
      invalidate()
    }
    surface?.addEventListener('keydown',key)
    return ()=>surface?.removeEventListener('keydown',key)
  },[gl,phase,exteriorPaused,invalidate])
  return phase==='exterior'&&<OrbitControls enabled={!exteriorPaused} ref={orbit} target={end.target} enableZoom={false} enableDamping dampingFactor={.085} rotateSpeed={.48} enablePan={false} minDistance={34} maxDistance={65} minPolarAngle={.68} maxPolarAngle={Math.PI*.52}/>
}

