import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createLift} from '../src/elevator/controller.js'
const contract=JSON.parse(await readFile('public/tower/elevator_contract.json'))
const warmed=new Set(['F01']),priorities=[],visits=[],checks=[]
const lift=createLift(contract,id=>warmed.has(id),id=>priorities.push(id))
const tick=(steps,blocked=false,latched=true)=>{for(let i=0;i<steps;i++){
  lift.step(1/60,blocked,latched)
  if(lift.opening>0)assert.ok(lift.dock&&Math.abs(lift.height-lift.dock.elevation_m)<.000001)
}}
const wait=predicate=>{for(let i=0;i<6000;i++){if(predicate())return;tick(1)}throw Error(lift.phase)}
assert.equal(lift.request('F00'),false)
lift.request('F03');lift.request('F03');lift.request('F06');lift.request('F02')
assert.deepEqual(lift.pending,['F03','F06','F02'])
tick(120);assert.equal(lift.height,0);assert.equal(lift.phase,'idle');checks.push('Destination readiness inhibits dispatch')
warmed.add('F03');tick(120,false,false);assert.equal(lift.phase,'idle');checks.push('Unproven physical latch inhibits drive')
tick(120,true,true);assert.equal(lift.phase,'idle');checks.push('Occupied sill inhibits departure')
for(const id of ['F03','F06','F02']){
  warmed.add(id);wait(()=>lift.phase==='open');visits.push(lift.dock.id);assert.equal(lift.dock.id,id)
  if(id==='F03'){
    wait(()=>lift.phase==='closing'&&lift.opening<.8)
    const fraction=lift.opening
    tick(1,true);assert.equal(lift.phase,'opening');tick(1,true);assert.ok(lift.opening>fraction)
    wait(()=>lift.phase==='open');tick(400,true);assert.equal(lift.phase,'open');checks.push('Closing obstruction reverses both paired door tracks and holds open')
  }
  wait(()=>lift.phase==='idle')
}
assert.deepEqual(visits,['F03','F06','F02']);checks.push('FIFO conflicting calls, duplicate suppression and remote pickup')
assert.equal(lift.pending.length,0)
await writeFile(process.argv[2]||'qa/phase04/interlocks.json',JSON.stringify({checks,visits,priorities},null,2))
