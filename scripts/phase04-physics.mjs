import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {Vector3} from 'three'
import {models,manifest,root} from './physics-fixture.mjs'
import {createSimulation} from '../src/player/simulation.js'
import {bindElevator} from '../src/elevator/binding.js'

const contract=JSON.parse(await readFile(root+'elevator_contract.json'))
const sim=await createSimulation(models,manifest,new Vector3(4.4,1.65,-6.7),find=>bindElevator(contract,find,()=>true,()=>{}))
const state=sim.elevator.state,results=[]
const leaves=contract.doors.map(d=>({...d,visual:models.map(m=>m.scene.getObjectByName(d.node)).find(Boolean)}))
function checkDoors(){
  for(const leaf of leaves){
    const fraction=!leaf.floor_id||leaf.floor_id===state.dock?.id?state.opening:0
    const expected=leaf.closed_local[2]+leaf.open_delta[2]*fraction
    assert.ok(Math.abs(leaf.visual.position.z-expected)<.001,leaf.node+' interlock pose')
  }
  if(state.opening>0)assert.ok(state.dock&&Math.abs(state.height-state.dock.elevation_m)<contract.docking_tolerance_m)
}
const tick=(n,dx=0,dz=0)=>{for(let i=0;i<n;i++)sim.tick(dx/60,dz/60)}
function wait(predicate){for(let i=0;i<2200;i++){if(predicate())return;tick(1)}throw Error('Timeout '+state.phase+' '+sim.position.toArray())}
try{
  state.request('F01');wait(()=>state.phase==='open')
  tick(46,-1.5);assert.ok(sim.position.x<3.4&&sim.position.x>3);state.request('F06')
  tick(150);assert.equal(state.phase,'open')
  tick(48,-1.5);assert.ok(sim.elevator.aboard(sim.position),sim.position.toArray())
  for(const id of ['F06','F01','F02','F03','F04','F05','F06']){
    state.request(id);state.request(id)
    let maxBodyError=0,maxError=0,maxStep=0,last=state.height
    for(let i=0;i<2000;i++){
      sim.tick(0,(i<20?.002:0))
      checkDoors();maxBodyError=Math.max(maxBodyError,sim.bodyError())
      if(state.phase==='travel'){assert.equal(state.opening,0);maxError=Math.max(maxError,Math.abs(sim.position.y-state.height-1.65))}
      maxStep=Math.max(maxStep,Math.abs(last-state.height));last=state.height
      if(state.dock?.id===id&&state.phase==='open')break
    }
    assert.equal(state.dock?.id,id);assert.equal(state.phase,'open')
    assert.ok(maxError<.055,'carry error '+maxError+' '+sim.position.toArray());assert.ok(maxStep<.05)
    assert.ok(maxBodyError<.001);results.push({id,maxBodyError,maxError,maxStep,eye:sim.position.toArray()})
  }
  tick(92,1.5);assert.ok(sim.position.x>4,sim.position.toArray())
  wait(()=>state.phase==='idle')
  const leaf=leaves.find(d=>d.floor_id==='F03')
  leaf.visual.position.z+=.065
  state.request('F01');tick(90);assert.equal(state.phase,'idle')
  leaf.visual.position.z=leaf.closed_local[2]
  wait(()=>state.phase==='travel')
  await writeFile(process.argv[2]||'qa/phase04/elevator-physics.json',JSON.stringify(results,null,2))
  console.log(results)
}finally{sim.free()}
