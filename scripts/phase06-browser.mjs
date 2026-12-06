import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {encode} from './phase04-browser.mjs'

export async function testExhibitions({device,report,call,go,url,outside,ready,waitFor,button,delay,evaluate,key,mouse,touch,shot,output,frames,persist}){
  const mobile=device==='exhibit-touch'
  if(device==='exhibit-playback'){
    report.recordings=[]
    for(const name of ['exhibition.webm','touch-exhibition.webm']){
      await go(pathToFileURL(resolve(output,name)).href)
      await waitFor("document.querySelector('video')?.readyState>=2")
      const result=await evaluate(`(async()=>{const v=document.querySelector('video');v.muted=true;v.playbackRate=2;await v.play();await new Promise((ok,fail)=>{v.onended=ok;v.onerror=fail});return {seconds:v.duration,width:v.videoWidth,height:v.videoHeight,frames:v.getVideoPlaybackQuality().totalVideoFrames}})()`)
      assert.ok(result.frames>30);report.recordings.push({name,...result})
    }
    await go(new URL('/classic',url).href);await waitFor("!!document.querySelector('.ed-index a')")
    const projects=await evaluate("Array.from(document.querySelectorAll('.ed-index a'),a=>a.pathname)")
    assert.equal(projects.length,7);assert.ok(!projects.some(x=>x.includes('ProfitMaster')))
    report.classicLinks=projects
    return
  }
  // Read the existing runtime through the browser profiler hook. No test API is shipped.
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.testRoots=new Map();let seq=0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>++seq,onCommitFiberRoot:(id,root)=>testRoots.set(id,root),onCommitFiberUnmount(){},onPostCommitFiberRoot(){}};
    window.testRuntime=()=>{const stack=[...testRoots.values()].map(r=>r.current);while(stack.length){const n=stack.pop();if(n.memoizedProps?.runtime?.sim)return n.memoizedProps.runtime;if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling)}};
  `})
  const items=JSON.parse(await readFile('public/tower/interaction_manifest.json')).filter(i=>i.object_type==='hotspot')
  const entries=JSON.parse(await readFile('src/exhibitions/registry.json'))
  const path=x=>new URL(x,url).href
  await go(url);await waitFor(outside);await waitFor("performance.getEntriesByName('tower-ready').length")
  report.bundle=await evaluate("document.querySelector('script[type=module]').src")
  await button('Explore↗');await waitFor(ready);await waitFor("!!testRuntime()")
  async function pose(item){
    const angles=await evaluate(`(()=>{const eye=${JSON.stringify(item.approach_eye)},target=${JSON.stringify(item.target)},v=qaCamera.position.clone().fromArray(eye);
      testRuntime().sim.place(v);const before=qaCamera.rotation.clone().setFromQuaternion(qaCamera.quaternion,'YXZ');
      const c=qaCamera.clone();c.position.copy(v);c.lookAt(...target);const after=c.rotation.clone().setFromQuaternion(c.quaternion,'YXZ');
      const dy=after.y-before.y;return [-Math.atan2(Math.sin(dy),Math.cos(dy))/.004,-(after.x-before.x)/.004]})()`)
    await mouse('mousePressed',200,230,1);await mouse('mouseMoved',223,230,1);await mouse('mouseMoved',200+angles[0],230+angles[1],1);await mouse('mouseReleased',200+angles[0],230+angles[1])
    await delay(370)
  }
  const poseNow=()=>evaluate('[...qaCamera.position.toArray(),...qaCamera.quaternion.toArray()]')
  async function tapSelector(selector){
    const [x,y]=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`)
    if(mobile){await touch('touchStart',x,y);await touch('touchEnd')}else{await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y)}
  }
  const visible="!!document.querySelector('dialog[open]')"
  if(device==='exhibit-sprint'){
    // Measure velocity at the existing fixed-step Rapier boundary from actual key events.
    await evaluate(`(()=>{
      const sim=testRuntime().sim,tick=sim.tick.bind(sim)
      window.sprintSamples=[]
      sim.tick=(dx,dz)=>{const before=sim.position.clone();tick(dx,dz);sprintSamples.push({
        speed:60*Math.hypot(dx,dz),distance:before.distanceTo(sim.position),hit:sim.lastHit
      })}
    })()`)
    const sample=async(n=40)=>{
      await evaluate('sprintSamples.length=0')
      await waitFor('sprintSamples.length>='+n)
      return evaluate('sprintSamples.slice(0,'+n+')')
    }
    await key('KeyW',true);const walk=await sample()
    await key('ShiftLeft',true);const run=await sample()
    await key('KeyD',true);const diagonal=await sample()
    await key('ShiftLeft',false);const released=await sample()
    await key('KeyW',false);await key('KeyD',false)
    const speed=rows=>rows.at(-1).speed
    const ratio=speed(run)/speed(walk)
    assert.ok(ratio>1.55&&ratio<1.65)
    assert.ok(Math.abs(speed(diagonal)-speed(run))<.035)
    assert.ok(Math.abs(speed(released)-speed(walk))<.045)
    assert.ok(run.some(x=>x.speed>2.3&&x.speed<3.58)&&released.some(x=>x.speed>2.3&&x.speed<3.58))
    await key('ShiftRight',true);await key('KeyW',true);await sample(10)
    await evaluate("window.dispatchEvent(new Event('blur'))");await waitFor("document.querySelector('main').dataset.walk==='paused'")
    await button('Resume exploration')
    const idle=await sample(10);assert.equal(speed(idle),0)
    await key('ShiftRight',false);await key('KeyW',false)
    report.sprint={walk:speed(walk),run:speed(run),diagonal:speed(diagonal),released:speed(released),ratio,
      maxActualRun:Math.max(...run.map(x=>x.distance))*60,maxActualWalk:Math.max(...walk.map(x=>x.distance))*60,afterBlur:speed(idle)}
    return
  }
  if(device==='exhibit-access'){
        await pose(items[0])
    await call('Browser.grantPermissions',{origin:new URL(url).origin,permissions:['pointerLock']},false)
    await evaluate("(()=>{const c=document.querySelector('canvas'),original=c.requestPointerLock.bind(c);c.requestPointerLock=(...args)=>original(...args).catch(e=>{window.lockError=e.name+' '+e.message;throw e})})()")
    await tapSelector('.mouse-lock')
    await delay(450)
    if(await evaluate('window.lockError'))throw Error(await evaluate('window.lockError'))
    await waitFor("document.pointerLockElement===document.querySelector('canvas')")
    await key('KeyE',true);await key('KeyE',false);await waitFor(visible)
    assert.ok(await evaluate('document.pointerLockElement===null'))
    for(let i=0;i<5;i++){await key('Tab',true);await key('Tab',false);assert.ok(await evaluate("document.activeElement.closest('dialog')!==null"))}
    await tapSelector('.exhibition header button');await waitFor(ready)
    assert.ok(await evaluate('document.pointerLockElement===null'))
    assert.ok(await evaluate("document.activeElement===document.querySelector('.viewport')"))
    report.pointerLock={released:true,focusContained:true,returnedUnlocked:true};await persist();await delay(1600);await tapSelector('.mouse-lock');await delay(500);if(await evaluate('window.lockError'))throw Error('Reacquiring lock: '+await evaluate('window.lockError'));await waitFor("!!document.pointerLockElement")
    await key('KeyE',true);await key('KeyE',false);await waitFor(visible)
    for(let i=0;i<5;i++){
      await key('Tab',true);await key('Tab',false)
      // Browsers may briefly move focus to the address bar at the end of a modal tab cycle.
      assert.ok(await evaluate("!document.activeElement.closest('.walk-strip,.floor-nav,.viewport')"))
    }
    await tapSelector('.exhibition header button');await waitFor(ready)
    report.pointerLock={released:true,focusContained:true,restoredByGesture:true}
    return
  }
  report.displays=[]
  for(const [i,item] of (device==='exhibit-recovery'?[]:mobile?items.filter(x=>x.content_id==='project.Aurelis'):items).entries()){
    await pose(item)
    if(item.content_id==='project.Aurelis'){
      await call('Page.startScreencast',{format:'jpeg',quality:86,maxWidth:1440,maxHeight:900,everyNthFrame:2});await delay(1000)
      await shot(mobile?'touch-screen':'architectural-screen')
    }
    const before=await poseNow()
    const screenDistance=Math.hypot(...item.target.map((v,j)=>v-before[j]))
    assert.ok(screenDistance>.35&&screenDistance<2.6,item.object_id+' approaching distance '+screenDistance)
    const c=await evaluate('(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()')
    if(mobile){await touch('touchStart',...c);await touch('touchEnd')}
    else if(i%2){await mouse('mousePressed',...c,1);await mouse('mouseReleased',...c)}
    else{await key('KeyE',true);await key('KeyE',false)}
    await waitFor(visible)
    assert.ok(await evaluate(visible),'Open '+item.object_id+' pose='+before+' hint='+await evaluate("document.querySelector('.walk-strip')?.innerText"))
    assert.equal(await evaluate("document.querySelector('#ex-title').textContent"),entries[item.content_id].title)
    assert.equal(await evaluate("document.activeElement===document.querySelector('.exhibition header button')"),true)
    if(item.content_id==='project.Aurelis'){
      assert.equal(await evaluate("performance.getEntriesByType('resource').filter(x=>x.name.includes('/portfolio/media/')).length"),0)
      await shot(mobile?'touch-exhibition':'exhibition');await delay(1100)
      await tapSelector('.plate-image');await waitFor("document.querySelector('.plate-viewer[open] img')?.naturalWidth>0")
      await delay(850);await tapSelector('.plate-viewer .plate-controls button:last-child');await waitFor("document.querySelector('.plate-viewer img')?.src.includes('residence')&&document.querySelector('.plate-viewer img').naturalWidth>0")
      await shot(mobile?'touch-gallery':'gallery');await delay(850)
      await tapSelector('.plate-toolbar>button');await waitFor("!document.querySelector('.plate-viewer[open]')")
    }
    const frozen=await poseNow();await key('ShiftLeft',true);await key('KeyW',true);await delay(100);await key('KeyW',false);await key('ShiftLeft',false)
    assert.deepEqual(await poseNow(),frozen)
    if(mobile)await tapSelector('.exhibition header button')
    else{await key('Escape',true);await key('Escape',false)}
    await waitFor(ready);await delay(120)
    const after=await poseNow(),delta=Math.max(...after.map((v,j)=>Math.abs(before[j]-v)))
    assert.ok(delta<.004,'pose drift '+delta)
    assert.equal(await evaluate("document.activeElement===document.querySelector('.viewport')"),true)
    report.displays.push({id:item.object_id,content:item.content_id,screenDistance,delta});await persist()
    if(item.content_id==='project.Aurelis'){
      await delay(600);await call('Page.stopScreencast');report.recording=await encode(frames,output+(mobile?'touch-exhibition':'exhibition')+'.webm')
    }
  }
  if(!mobile){
    const first=items[0],far={...first,approach_eye:[first.approach_eye[0],first.approach_eye[1],first.approach_eye[2]+3]}
    await pose(far);await key('KeyE',true);await key('KeyE',false);assert.ok(!await evaluate(visible))
    await pose(first)
    await evaluate(`qaScene.getObjectByName('${first.surface_node}').visible=false`)
    await key('KeyE',true);await key('KeyE',false);assert.ok(!await evaluate(visible))
    await evaluate(`qaScene.getObjectByName('${first.surface_node}').visible=true`)
        // Place a second copy of the actual opaque panel face in the ray for a controlled visual obstruction.
    await evaluate(`(()=>{let face;qaScene.getObjectByName('${first.surface_node}').traverse(n=>{if(n.material?.name==='Portfolio | ${first.surface_node}')face=n});const block=face.clone();block.name='QA obstruction';face.matrixWorld.decompose(block.position,block.quaternion,block.scale);block.position.z+=.35;qaScene.add(block);block.updateMatrixWorld(true)})()`)
    await key('KeyE',true);await key('KeyE',false);assert.ok(!await evaluate(visible),'Nearer physical surface must occlude')
    await evaluate("void qaScene.remove(qaScene.getObjectByName('QA obstruction'))")
    await evaluate("testRuntime().sim.elevator.state.request('F06')")
    await key('KeyE',true);await key('KeyE',false);await waitFor(visible)
    const liftStart=await evaluate('testRuntime().sim.elevator.state.height')
    await delay(1800)
    const liftEnd=await evaluate('testRuntime().sim.elevator.state.height')
    assert.ok(liftEnd>liftStart+.1,'Remote cabin must advance during reading')
    report.remoteCabinTravel=liftEnd-liftStart
    await tapSelector('.exhibition header button');await waitFor(ready)
    const behind={...first,approach_eye:[first.approach_eye[0],first.approach_eye[1],first.target[2]-1]}
    await pose(behind);await key('KeyE',true);await key('KeyE',false);assert.ok(!await evaluate(visible))
    report.hiddenRangeAndReverse=true
  }
  for(const id of [...Object.keys(entries),'unknown']){
    await go(path('/exhibitions/'+id));await waitFor(visible)
    assert.equal(await evaluate("document.querySelector('#ex-title').textContent"),entries[id]?.title||'Exhibition unavailable')
    assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth"))
    assert.ok(!await evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/tower/models/')||r.name.includes('/portfolio/media/'))"))
  }
  report.directLinks=Object.keys(entries).length;report.invalidLink=true
}
