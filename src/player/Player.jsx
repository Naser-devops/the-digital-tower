import {exhibitionPicker} from '../exhibitions/picker'
import {liftControls} from '../elevator/controls'
import {useEffect,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Euler,MathUtils,Vector3} from 'three'


const dt=1/60
const moveCodes=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown'])
const sprintCodes=new Set(['ShiftLeft','ShiftRight'])
const report=(name,detail)=>window.dispatchEvent(new CustomEvent('tower:'+name,{detail}))
const label=item=>item.object_type==='lift_call'?'Lift call':item.content_id.split('.').at(-1).replaceAll('_',' ')

export default function Player({runtime,controlsRef,onMode,onExhibit,onNear,onLift,navigation,onFloorChange}){
  const {camera,gl,invalidate,scene}=useThree()
  const state=useRef(null)
  useEffect(()=>{
    const {sim,items,anchors}=runtime
    const canvas=gl.domElement, surface=canvas.closest('.viewport')
    const pickDisplay=exhibitionPicker(items,scene,camera,canvas,sim)
    const lift=liftControls(scene,items,camera,canvas,sim)
    let lastLift='',freeLook=false
    const keys=new Set(),rotation=new Euler().setFromQuaternion(camera.quaternion,'YXZ')
    const previous=new Vector3()
    let mode='preparing',drag=null,locked=false,near=null,vx=0,vz=0,acc=0,check=0,fresh=true

    const home=camera.position.clone(),homeRotation=camera.quaternion.clone()
    function clear(){keys.clear();vx=0;vz=0;acc=0;drag=null;fresh=true}
    function change(next){mode=next;onMode(next);invalidate()}
    function pause(){
      if(mode!=='walking')return
      clear();change('paused')
      if(document.pointerLockElement===canvas)document.exitPointerLock()
    }
    function start(lock=false){
      if(!sim)return
      clear();surface.focus({preventScroll:true});change('walking')
      if(lock)try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{/* Drag-look remains available. */}
    }
    function look(x,y){
      if(navigation.active&&(x||y))freeLook=true
      rotation.y-=x;rotation.x=MathUtils.clamp(rotation.x-y,-1.44,1.44)
      camera.quaternion.setFromEuler(rotation);invalidate()
    }
    function setNear(item){
      if(item?.object_id===near?.object_id)return
      near=item;onNear(item?label(item):'')
      report('proximity',item?{objectId:item.object_id,contentId:item.content_id,floorId:item.floor_id,surfaceNode:item.surface_node,pose:{eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),mode}}:null)
    }
    function scan(){
      const c=lift.nearby(),aboard=sim.elevator.aboard(sim.position),state=sim.elevator.state
      // The sill is shared by the cabin and landing. Use the inner door plane
      // for UI ownership, independently of the smaller passenger carry region.
      const p=sim.position,inside=aboard||(p.x<3.35&&Math.abs(p.z+6.7)<1.08&&Math.abs(p.y-state.height-1.65)<.45)
      onFloorChange(inside?state.floor:anchors.reduce((a,b)=>Math.abs(p.y-a.position[1])<Math.abs(p.y-b.position[1])?a:b).floor_id)
      lift.highlight(inside&&!c?.cabin?null:c)
      const info={aboard,call:!inside&&c&&!c.cabin?c.id:null,floor:state.floor,direction:state.direction,phase:state.phase}
      const key=aboard||info.call?JSON.stringify(info):''
      if(key!==lastLift){lastLift=key;onLift(key?info:null)}
      setNear(inside||navigation.active?null:pickDisplay())

    }
    function openExhibition(item){
      if(!item||mode!=='walking'||navigation.active||sim.elevator.aboard(sim.position))return false
      clear();change('exhibition')
      if(document.pointerLockElement===canvas)document.exitPointerLock()
      onExhibit(item.content_id)
      return true
    }
    function faceArrival(anchor){
      camera.position.copy(sim.position)
      camera.lookAt(...anchor.target)
      rotation.setFromQuaternion(camera.quaternion,'YXZ')
      previous.copy(sim.position)
      onFloorChange(anchor.floor_id)
    }
    function recover(){
      if(!sim)return
      navigation.cancel();clear();sim.place(home);camera.position.copy(home);camera.quaternion.copy(homeRotation)
      rotation.setFromQuaternion(camera.quaternion,'YXZ');previous.copy(home);setNear(null);invalidate()
    }
    function input(code,down){
      if(!down){keys.delete(code);return}
      if(mode!=='walking'||navigation.direct)return
      if(sprintCodes.has(code)){
        if(!navigation.active)keys.add(code)
      }else if(moveCodes.has(code)){
        navigation.cancel();keys.add(code)
      }
      invalidate()
    }
    function key(e){
      if(e.type==='keyup'){input(e.code,false);return}
      if(mode!=='walking'||e.target.closest?.('.floor-nav,dialog'))return
      if(sprintCodes.has(e.code)){input(e.code,true);return}
      if(e.type==='keydown'&&e.code==='Escape'){pause();return}
      if(e.type==='keydown'&&!e.repeat&&e.code==='KeyE'){if(!navigation.active&&!openExhibition(pickDisplay()))lift.activate(lift.nearby());return}
      if(e.type==='keydown'&&!e.repeat&&/^Digit[1-6]$/.test(e.code)&&sim.elevator.aboard(sim.position)){if(!navigation.active)lift.choose('F0'+e.code.at(-1));return}
      if(e.target.closest?.('.floor-nav'))return
      if(e.code==='Tab'){
        if(sim.elevator.aboard(sim.position)||lift.nearby())return
        return
      }
      if(moveCodes.has(e.code)){e.preventDefault();input(e.code,e.type==='keydown')}
    }
    function lockChange(){
      const current=document.pointerLockElement===canvas
      if(locked&&!current)pause()
      locked=current
    }
    function down(e){
      if(mode!=='walking')return
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false}
      canvas.setPointerCapture?.(e.pointerId)
    }
    function move(e){
      if(mode!=='walking')return
      if(drag&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>5)drag.moved=true
      if(locked)look(e.movementX*.002,e.movementY*.002)
      else if(drag?.id===e.pointerId){look((e.clientX-drag.x)*.004,(e.clientY-drag.y)*.004);drag.x=e.clientX;drag.y=e.clientY}
    }
    function up(e){if(!navigation.active&&mode==='walking'&&e.type==='pointerup'&&drag?.id===e.pointerId&&!drag.moved&&e.button===0){
      const exhibit=locked?pickDisplay():pickDisplay(e.clientX,e.clientY)
      if(!openExhibition(exhibit))lift.activate(locked?lift.pick():lift.pick(e.clientX,e.clientY))
    }drag=null}
    function visibility(){if(document.hidden)pause()}
    const listeners=[[window,'keydown',key],[window,'keyup',key],[window,'blur',pause],[surface,'blur',clear],[document,'visibilitychange',visibility],[document,'pointerlockchange',lockChange],[canvas,'pointerdown',down],[document,'pointermove',move],[canvas,'pointerup',up],[canvas,'pointercancel',up]]
    listeners.forEach(([el,type,fn])=>el.addEventListener(type,fn))
    controlsRef.current={exhibit:()=>openExhibition(pickDisplay()),closeExhibition:()=>{if(mode==='exhibition')start(false)},start,pause,recover,input,call:()=>!navigation.active&&lift.activate(lift.nearby()),choose:id=>!navigation.active&&lift.choose(id),focus:()=>surface.focus({preventScroll:true})}
    sim.place(home);previous.copy(home)
    if(document.hidden)change('paused');else start(false)
    performance.mark('first-person-control')
      if(import.meta.env.DEV && new URLSearchParams(location.search).has('playerQA')){
        window.towerPlayerQA={
          floor(id){const a=anchors.find(x=>x.floor_id===id);if(!a)throw Error(id);this.pose(a.position,a.target)},
          pose(eye,target){clear();const p=new Vector3(...eye);sim.place(p);previous.copy(p);camera.position.copy(p);camera.lookAt(...target);rotation.setFromQuaternion(camera.quaternion,'YXZ');invalidate()},
          sample(){return {eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),grounded:sim.grounded,lift:{phase:sim.elevator.state.phase,height:sim.elevator.state.height,open:sim.elevator.state.opening,floor:sim.elevator.state.floor,aboard:sim.elevator.aboard(sim.position)},hit:sim.lastHit,hotspot:near?.object_id,mode}}
        }
      }

    state.current=(elapsed)=>{
      if(mode==='exhibition'){
        // Keep the independent lift, its latches and its collision bodies advancing.
        acc+=Math.min(elapsed,.1);while(acc>=dt){sim.tick(0,0);acc-=dt}
        invalidate();return
      }
      if(mode!=='walking'||!sim)return
      if(fresh){elapsed=0;fresh=false}
      acc+=Math.min(elapsed,.1)
      while(acc>=dt){
        const held=(k)=>Number(keys.has(k))
        look((held('ArrowRight')-held('ArrowLeft'))*1.65*dt,(held('PageDown')-held('PageUp'))*1.2*dt)
        const f=held('KeyW')-held('KeyS')+held('ArrowUp')-held('ArrowDown'),side=held('KeyD')-held('KeyA')
        const sprint=!navigation.active&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))
        const length=Math.max(1,Math.hypot(f,side)),speed=2.25*(sprint?1.6:1)/length
        const sn=Math.sin(rotation.y),cs=Math.cos(rotation.y),gain=1-Math.exp(-(f||side?6.8:11)*dt)
        vx+=((cs*side-sn*f)*speed-vx)*gain;vz+=((-sn*side-cs*f)*speed-vz)*gain
        const guided=navigation.step(runtime,faceArrival)
        if(!navigation.active)freeLook=false
        if(guided){
          vx=guided[0];vz=guided[1]
          if(!freeLook&&Math.hypot(vx,vz)>.2){
            const desired=Math.atan2(-vx,-vz),delta=desired-rotation.y
            rotation.y+=MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-1.6*dt,1.6*dt)
            camera.quaternion.setFromEuler(rotation)
          }
        }
        previous.copy(sim.position);sim.tick(vx*dt,vz*dt);acc-=dt
        if(guided){vx=0;vz=0}
      }
      const eyeY=camera.position.y
      camera.position.lerpVectors(previous,sim.position,acc/dt)
      if(sim.elevator.state.phase==='travel'&&sim.elevator.aboard(sim.position))camera.position.y=sim.position.y
      else if(sim.grounded && Math.abs(eyeY-camera.position.y)<.30)camera.position.y=MathUtils.damp(eyeY,camera.position.y,20,Math.min(elapsed,.1))
      check+=elapsed
      if(check>=.12){scan();check=0}
      invalidate()
    }
    return ()=>{
      listeners.forEach(([el,type,fn])=>el.removeEventListener(type,fn))
      if(document.pointerLockElement===canvas)document.exitPointerLock()
      lift.highlight(null);onLift(null)
      controlsRef.current=null;state.current=null;delete window.towerPlayerQA
      if(near)report('proximity',null)
    }
  },[runtime,camera,gl,scene,invalidate,controlsRef,onMode,onExhibit,onNear,onLift,navigation,onFloorChange])
  useFrame((_,elapsed)=>state.current?.(elapsed))
  return null
}
