import {approachPath} from './approachPath.js'

export function createNavigation(publish){
  let trip=null
  function stage(name){
    trip.stage=name;trip.stalled=0;trip.last=null
    publish({id:trip.id,stage:name})
  }
  function finish(message){
    if(!trip)return
    trip.lift?.cancelRequests('guide')
    trip=null;publish(message?{message}:null)
  }
  function begin(id,instant=false){
    if(trip||!/^F0[1-6]$/.test(id))return false
    trip={id,instant};stage('Preparing route');return true
  }
  function step(runtime,onArrival){
    if(!trip)return null
    const {sim,anchors,paths,prepared,prioritize}=runtime
    const p=sim.position,lift=sim.elevator.state
    const anchor=anchors.find(a=>a.floor_id===trip.id)
    const route=(id,kind)=>paths.paths.find(r=>r.id===id+'.'+kind).control_points.map(c=>c.position)
    function follow(points){
      if(!points){finish('Walk to a clear landing and select the floor again.');return}
      trip.points=points.slice()
    }
    function steer(){
      while(trip.points.length){
        const [x,,z]=trip.points[0],dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
        if(d<.06){trip.points.shift();continue}
        if(trip.last&&Math.hypot(p.x-trip.last[0],p.z-trip.last[1])<.001)trip.stalled++
        else trip.stalled=0
        trip.last=[p.x,p.z]
        if(trip.stalled>65){finish('Path obstructed. You have walking control.');return}
        const speed=Math.min(1.95,d*8)
        return [speed*dx/d,speed*dz/d]
      }
    }
    if(trip.stage==='Preparing route'){
      prioritize(trip.id);trip.lift=lift
      if(!prepared(trip.id))return [0,0]
      if(trip.instant){
        sim.place(p.clone().fromArray(anchor.position));onArrival?.(anchor);finish();return [0,0]
      }
      if(sim.elevator.aboard(p)){lift.request(trip.id,'guide');stage('Riding elevator')}
      else{
        const source=anchors.reduce((best,a)=>Math.abs(p.y-a.position[1])<Math.abs(p.y-best.position[1])?a:best)
        if(Math.abs(p.y-source.position[1])>.32){finish('Finish the stairs on a landing before starting guidance.');return [0,0]}
        trip.source=source.floor_id
        if(trip.source===trip.id){stage('Approaching arrival');follow(approachPath(p.toArray(),anchor.position,sim.clearSegment))}
        else{
          stage('Walking to elevator')
          const landing=route(trip.source,'board')[1]
          follow(approachPath(p.toArray(),landing,sim.clearSegment))
        }
      }
    }
    if(!trip)return [0,0]
    if(trip.stage==='Walking to elevator'||trip.stage==='Approaching arrival'){
      const v=steer();if(v)return v
      if(!trip)return [0,0]
      if(trip.stage==='Approaching arrival'){finish();return [0,0]}
      lift.request(trip.source,'guide');stage('Waiting for elevator')
    }
    if(trip.stage==='Waiting for elevator'&&lift.dock?.id===trip.source&&lift.phase==='open'){
      stage('Boarding');follow(route(trip.source,'board').slice(2))
    }
    if(trip.stage==='Boarding'){
      if(lift.dock?.id!==trip.source||lift.phase!=='open'){lift.request(trip.source,'guide');return [0,0]}
      lift.request(trip.source,'guide')
      const v=steer();if(v)return v
      if(!trip)return [0,0]
      lift.request(trip.id,'guide');stage('Riding elevator')
    }
    if(trip.stage==='Riding elevator'&&lift.dock?.id===trip.id&&lift.phase==='open'){
      stage('Leaving elevator');follow([...route(trip.id,'exit').slice(1,4),anchor.position])
    }
    if(trip.stage==='Leaving elevator'){
      if(lift.dock?.id!==trip.id||lift.phase!=='open'){lift.request(trip.id,'guide');return [0,0]}
      lift.request(trip.id,'guide')
      const v=steer();if(v)return v
      finish()
    }
    return [0,0]
  }
  return {begin,step,cancel:()=>finish(),get active(){return !!trip},get direct(){return !!trip?.instant}}
}
