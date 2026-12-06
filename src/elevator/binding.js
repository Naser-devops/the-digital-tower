import {Vector3} from 'three'
import {createLift} from './controller.js'

export function bindElevator(contract,find,ready,prioritize){
  const state=createLift(contract,ready,prioritize)
  const cabin=find(contract.cabin_node)
  const leaves=contract.doors.map(d=>({...d,visual:find(d.node)}))
  // Reuse the six authored engraving meshes as the landing readouts.
  const indicators=contract.stops.map(s=>find('Lift_Indicator_'+s.id))
  const glyphs=new Map(indicators.map((node,i)=>[contract.stops[i].id,node.geometry]))
  let displayed=null
  function updateIndicators(){
    const floor=state.floor
    if(displayed===floor)return
    displayed=floor
    for(const n of indicators)if(n.isMesh)n.geometry=glyphs.get(floor)
  }
  updateIndicators()
  const closed=new Vector3()
  const [cx,,cz]=contract.stops[0].cabin_base
  function aboard(p){
    return Math.abs(p.x-cx)<=1.1 && Math.abs(p.z-cz)<=1.12 && Math.abs(p.y-state.height-1.65)<.45
  }
  function occupied(p,radius){
    if(!state.dock)return false
    const {center,size}=state.dock.obstruction_sensor
    return Math.abs(p.x-center[0])<=size[0]/2+radius && Math.abs(p.z-center[2])<=size[2]/2+radius &&
      p.y>=center[1]-size[1]/2 && p.y-1.65<=center[1]+size[1]/2
  }
  function advance(dt,p,radius,bodiesAligned){
    const riding=aboard(p),old=state.opening
    let latched=true
    if(state.phase==='idle'&&state.pending.length){
      latched=leaves.every(d=>d.visual.position.distanceTo(closed.fromArray(d.closed_local))<.001)&&bodiesAligned()<.001
    }
    const delta=state.step(dt,occupied(p,radius),latched)
    if(delta){cabin.position.y=state.height;updateIndicators()}
    if(old!==state.opening){
      for(const d of leaves){
        const fraction=!d.floor_id||d.floor_id===state.dock?.id?state.opening:0
        d.visual.position.fromArray(d.closed_local)
        d.visual.position.x+=d.open_delta[0]*fraction
        d.visual.position.y+=d.open_delta[1]*fraction
        d.visual.position.z+=d.open_delta[2]*fraction
      }
    }
    return riding?delta:0
  }
  return {state,aboard,advance}
}
