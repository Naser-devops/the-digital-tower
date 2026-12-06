// All times are simulation seconds. A request stays in FIFO order until served.
export function createLift(contract, ready=()=>true, prioritize=()=>{}){
  const stops=contract.stops,queue=[],owners=new Map()
  let dock=stops[0],target=null,height=dock.elevation_m,open=0,phase='idle',elapsed=0,duration=0,start=height
  const ease=t=>t*t*t*(10+t*(-15+6*t))
  function request(id,owner='manual'){
    const stop=stops.find(s=>s.id===id)
    if(!stop)return false
    prioritize(id)
    if(dock===stop && phase!=='travel'){
      if(phase==='open'){elapsed=0;return true}
      if(phase==='closing'||phase==='idle'){phase='opening';return true}
      if(phase==='opening')return true
    }
    if(target!==stop){
      if(!owners.has(id)){queue.push(stop);owners.set(id,new Set())}
      owners.get(id).add(owner)
    }
    return true
  }
  function step(dt,blocked,latched=true){
    const previous=height
    switch(phase){
      case 'idle':
        if(queue.length&&!blocked&&latched&&ready(queue[0].id)){
          target=queue.shift();owners.delete(target.id)
          if(target===dock){target=null;phase='opening';break}
          start=height;elapsed=0;duration=Math.max(2,Math.abs(target.elevation_m-start)*1.875/2.8)
          dock=null;phase='travel'
        }
        break
      case 'travel':
        elapsed=Math.min(duration,elapsed+dt)
        height=start+(target.elevation_m-start)*ease(elapsed/duration)
        if(elapsed===duration){height=target.elevation_m;dock=target;target=null;phase='opening'}
        break
      case 'opening':
        if(ready(dock.id))open=Math.min(1,open+dt/1.1)
        if(open===1){elapsed=0;phase='open'}
        break
      case 'open':
        elapsed=blocked?0:elapsed+dt
        if(elapsed>=(queue.length ? .6 : 5))phase='closing'
        break
      case 'closing':
        if(blocked){phase='opening';break}
        open=Math.max(0,open-dt/1.1)
        if(open===0)phase='idle'
        break
    }
    return height-previous
  }
  return {request,cancelRequests(owner){
    for(const [id,set] of owners){set.delete(owner);if(!set.size){owners.delete(id);queue.splice(queue.findIndex(s=>s.id===id),1)}}
  },step,get height(){return height},get opening(){return open*open*(3-2*open)},get dock(){return dock},get phase(){return phase},
    get floor(){return stops.reduce((a,b)=>Math.abs(a.elevation_m-height)<=Math.abs(b.elevation_m-height)?a:b).id},
    get direction(){return target?Math.sign(target.elevation_m-start):0},get pending(){return queue.map(s=>s.id)}}
}
