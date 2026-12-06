import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {models,manifest,root} from './physics-fixture.mjs'
import {Vector3} from 'three'
import {createSimulation} from '../src/player/simulation.js'

const simulation=await createSimulation(models,manifest,new Vector3(10.5,1.65,-6.7))
const result=[]
function walk(name,eye,dx,dz,frames,check){
  simulation.place(new Vector3(...eye))
  for(let i=0;i<10;i++)simulation.tick(0,0)
  const contacts=new Set()
  for(let i=0;i<frames;i++){
    simulation.tick(dx/60,dz/60)
    if(simulation.lastHit)contacts.add(simulation.lastHit)
  }
  const end=simulation.position.toArray()
  result.push({name,eye,end,contacts:[...contacts],pass:check(end,contacts)})
}
try{
  walk('Closed entrance from inside',[10.5,1.65,-1.5],0,2,120,(p,c)=>p[2]<-.4&&[...c].some(n=>n.includes('Entrance')))
  walk('Closed lift and shaft',[5.3,6.65,-6.7],-2,0,140,(p,c)=>p[0]>3.35&&[...c].some(n=>n.includes('Door')))
  walk('Glass',[15.8,10.65,-7],2,0,140,(p,c)=>p[0]<17.85&&c.has('Collider_Facade_F03'))
  walk('Sofa',[16.2,6.65,-10.57],-2,0,140,(p,c)=>p[0]>14.78&&c.has('Collider_F02_Sofa_07'))
  walk('Gallery wall',[10,6.65,-11.7],0,-2,140,(p,c)=>p[2]>-13.17&&c.has('Collider_F02_GalleryWall'))
  for(const [side,eye,dx,dz] of [['east',[15.8,22.65,-7],2,0],['west',[1.4,22.65,-1.5],-2,0],['north',[10.7,22.65,-12],0,-2],['south',[9,22.65,-2],0,2]]){
    walk('Roof '+side,eye,dx,dz,140,(p,c)=>p[1]>22&&p[0]>.09&&p[0]<17.91&&p[2]<-.09&&p[2]>-13.91&&c.size>0)
  }
  walk('F01 stair ascent',[2.68,1.65,-8.68],0,-1.5,100,p=>p[1]>3.35)
  walk('Plaza stair ascent',[10.5,.78,2.9],0,-1.5,135,p=>p[1]>1.63)
  walk('Gravity',[10.5,3.15,-6.7],0,0,120,p=>Math.abs(p[1]-1.65)<.04)
  for(const [floor,base,height] of [['F01',0,5],['F02',5,4],['F03',9,4],['F04',13,4],['F05',17,4]]){
    simulation.place(new Vector3(2.68,base+1.65,-8.68))
    function travel(dx,dz,frames){for(let i=0;i<frames;i++)simulation.tick(dx/60,dz/60)}
    travel(0,0,15);travel(0,-1.5,126);travel(-1.5,0,46);travel(0,1.5,125);travel(0,0,30)
    const end=simulation.position.toArray()
    result.push({name:floor+' two-flight ascent',end,pass:Math.abs(end[1]-(base+height+1.65))<.05})
    travel(0,-1.5,126);travel(1.5,0,46);travel(0,1.5,125);travel(0,0,30)
    const back=simulation.position.toArray()
    result.push({name:floor+' two-flight descent',end:back,pass:Math.abs(back[1]-(base+1.65))<.05})
  }
  for(const [i,y] of [0,5,9,13,17,21].entries()){
    const floor='F0'+(i+1)
    walk(floor+' shaft barrier',[5.3,y+1.65,-6.7],-2,0,120,(p,c)=>p[0]>3.35&&[...c].some(n=>n.startsWith('Collider_Elevator_'+floor+'_Door')))
  }
  const contract=JSON.parse(await readFile(root+'elevator_contract.json','utf8'))
  for(const d of contract.entry_doors){
    const leaf=models.map(m=>m.scene.getObjectByName(d.node)).find(Boolean)
    leaf.position.fromArray(d.closed_local).add(new Vector3(...d.open_delta))
  }
  walk('Open entrance clearance',[10.5,1.65,-1.3],0,1.5,100,p=>p[2]>1)
  simulation.place(new Vector3(10.5,1.65,-6.7))
  for(let i=0;i<30;i++)simulation.tick(0,0)
  const safe=simulation.position.clone()
  simulation.place(new Vector3(10.5,-8,-6.7));simulation.tick(0,0)
  result.push({name:'Recovery after out-of-bounds fall',end:simulation.position.toArray(),pass:simulation.position.distanceTo(safe)<.02})
  const hotspots=JSON.parse(await readFile(root+'interaction_manifest.json','utf8'))
  for(const id of ['Hotspot_F01_Timeline','Hotspot_F02_Aurelis','Lift_Call_F06']){
    const target=hotspots.find(h=>h.object_id===id),eye=new Vector3(...target.approach_eye)
    const ray=new Vector3(...target.position).sub(eye),distance=ray.length()
    simulation.place(eye)
    result.push({name:id+' approach visibility',end:eye.toArray(),pass:distance<=2.15&&simulation.visible(eye,ray.normalize(),distance)})
  }
  await writeFile(process.argv[2] || 'qa/phase03/physics.json',JSON.stringify(result,null,2))
  console.log(result.map(r=>[r.name,r.pass,r.end.map(v=>v.toFixed(2)),r.contacts]))
  assert.ok(result.every(r=>r.pass),'One or more traversal checks failed')
}finally{simulation.free()}
