import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createSimulation} from '../src/player/simulation.js'
import {bindElevator} from '../src/elevator/binding.js'
import {createNavigation} from '../src/navigation/controller.js'
import {models,manifest,root} from './physics-fixture.mjs'
const json=async n=>JSON.parse(await readFile(root+n+'.json'))
const [contract,anchors,paths]=await Promise.all(['elevator_contract','camera_anchors','camera_paths'].map(json))
const sim=await createSimulation(models,manifest,new Vector3(10.5,1.65,-6.7),find=>bindElevator(contract,find,()=>true,()=>{}))
const runtime={sim,anchors,paths,prepared:()=>true,prioritize(){}}
let status
const nav=createNavigation(update=>{status=update})
const results=[]
try{
  for(const id of ['F01','F06','F03','F02','F04','F05','F01']){
    nav.begin(id);let maxStep=0
    for(let i=0;nav.active&&i<8000;i++){
      const prev=sim.position.clone(),v=nav.step(runtime)||[0,0]
      sim.tick(v[0]/60,v[1]/60);maxStep=Math.max(maxStep,prev.distanceTo(sim.position))
    }
    const expected=new Vector3().fromArray(anchors.find(a=>a.floor_id===id).position)
    assert.ok(!status&&!nav.active&&sim.position.distanceTo(expected)<.10,JSON.stringify({id,status,eye:sim.position}))
    assert.ok(maxStep<.08);results.push({id,maxStep,error:sim.position.distanceTo(expected)})
  }
  const items=await json('interaction_manifest')
  const joins=[]
  for(const item of items.filter(x=>x.object_id.startsWith('Hotspot_')&&x.approach_eye)){
    sim.place(new Vector3(...item.approach_eye))
    nav.begin(item.floor_id)
    for(let i=0;nav.active&&i<3200;i++){
      const v=nav.step(runtime)||[0,0];sim.tick(v[0]/60,v[1]/60)
    }
    const anchor=anchors.find(a=>a.floor_id===item.floor_id)
    joins.push({from:item.object_id,distance:sim.position.distanceTo(new Vector3(...anchor.position)),status})
  }
  await writeFile((process.argv[2]||'qa/phase05')+'/approaches.json',JSON.stringify(joins,null,2))
  assert.ok(joins.every(j=>j.distance<.1&&!j.status),JSON.stringify(joins.filter(j=>j.distance>=.1||j.status)))
  await writeFile((process.argv[2]||'qa/phase05')+'/navigation-physics.json',JSON.stringify(results,null,2))
}finally{sim.free()}

