import {encode} from './phase04-browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
export async function testNavigation({device,report,go,url,outside,ready,evaluate,waitFor,pose,mouse,touch,key,hold,shot,call,delay,output,frames,persist}){
  const mobile=device==='nav-touch',film=device==='nav-film'||mobile
  if(device==='nav-playback'){
    report.recordings=[]
    for(const file of ['facade-journey.webm','touch-navigation.webm']){
      await go(pathToFileURL(resolve(output,file)).href);await waitFor("document.querySelector('video')?.readyState>=2")
      const decoded=await evaluate(`(async()=>{const v=document.querySelector('video');v.muted=true;v.currentTime=0;v.playbackRate=3;await v.play();await new Promise((ok,fail)=>{v.onended=ok;v.onerror=fail});return {seconds:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames,width:v.videoWidth,height:v.videoHeight}})()`)
      report.recordings.push({file,...decoded})
    }
    return
  }
  await go(url);await waitFor(outside);await waitFor("performance.getEntriesByName('tower-ready').length>0")
  report.bundle=await evaluate("document.querySelector('script[type=module]').src")
  report.journeys=[]
  const selector=async s=>{
    const p=await evaluate("(()=>{const b=document.querySelector("+JSON.stringify(s)+");if(!b)throw Error("+JSON.stringify(s)+");const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
    await click(...p)
  }
  async function click(x,y){
    if(mobile){await touch('touchStart',x,y);await touch('touchEnd')}
    else{await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y)}
  }
  async function directory(id){
    await selector('.directory-toggle')
    await selector('[data-floor="'+id+'"]')
  }
  const hasTrip="document.querySelector('main').dataset.phase!=='exterior'"
  async function candidates(id){
    return evaluate('('+function(id){
      const root=qaScene.getObjectByName('Exterior_Glass_'+id),pts=[]
      root.traverse(n=>{
        if(!n.isMesh||!n.material.transparent)return
        const g=n.geometry,att=g.attributes.position
        for(let i=0;i<(g.index?.count??att.count);i+=3){
          const p=qaCamera.position.clone().set(0,0,0)
          for(let j=0;j<3;j++)p.add(qaCamera.position.clone().fromBufferAttribute(att,g.index?g.index.getX(i+j):i+j))
          n.localToWorld(p.divideScalar(3))
          if(p.x<12)continue
          const distance=p.distanceTo(qaCamera.position);p.project(qaCamera)
          const x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2
          if(document.elementFromPoint(x,y)?.tagName==='CANVAS')pts.push({x,y,distance})
        }
      })
      return pts.sort((a,b)=>a.distance-b.distance)
    }.toString()+')('+JSON.stringify(id)+')')
  }
  const titles=['Reception','Creative Studio','Engineering Lab','Cloud Center','Security Center','Rooftop']
  async function facade(id){
    const points=await candidates(id)
    for(const {x,y} of points){
      if(!mobile){
        await mouse('mouseMoved',x,y);await delay(85)
        if(await evaluate("document.querySelector('.orbit-hint')?.textContent")!==titles[+id.slice(1)-1])continue
      }
      await click(x,y);await delay(100)
      if(await evaluate(hasTrip))return [x,y]
    }
    throw Error('Could not select visible facade '+id+' at '+JSON.stringify(await pose()))
  }
  const exit=async()=>{await selector('.directory-toggle');await selector('.directory-panel button:last-child');await waitFor(outside)}
  async function arrive(id){
    await waitFor("document.querySelector('main').dataset.phase==='reception' && !document.querySelector('.route-status')")
    const p=await pose(),y=[1.65,6.65,10.65,14.65,18.65,22.65][+id.slice(1)-1]
    assert.ok(Math.hypot(p[0]-4.4,p[1]-y,p[2]+7)<.16,'Arrival '+id+' '+p+' '+await evaluate('document.body.innerText.slice(-200)'))
    assert.ok(await evaluate(ready));return p
  }
  if(device==='nav-interrupt'){
    // Verify a ray whose front intersection is the opaque architectural spine,
    // with a real floor-glass triangle further along that same ray.
    const occluded=await evaluate('('+function(){
      const camera=qaCamera,scene=qaScene,eye=camera.position
      const triangles=root=>{
        const result=[];root.traverse(n=>{
          if(!n.isMesh)return
          const g=n.geometry,a=g.attributes.position
          for(let i=0;i<(g.index?.count??a.count);i+=3){
            result.push([0,1,2].map(j=>n.localToWorld(eye.clone().fromBufferAttribute(a,g.index?g.index.getX(i+j):i+j))))
          }
        });return result
      }
      const glazing=Array.from({length:6},(_,i)=>triangles(scene.getObjectByName('Exterior_Glass_F0'+(i+1)))).flat()
      for(const [a,b,c] of triangles(scene.getObjectByName('Exterior_Spine'))){
        const center=a.clone().add(b).add(c).divideScalar(3),dir=center.clone().sub(eye).normalize()
        const ndc=center.clone().project(camera),x=(1+ndc.x)*innerWidth/2,y=(1-ndc.y)*innerHeight/2
        if(document.elementFromPoint(x,y)?.tagName!=='CANVAS')continue
        for(const [p,q,r] of glazing){
          const e=q.clone().sub(p),f=r.clone().sub(p),h=dir.clone().cross(f),det=e.dot(h)
          if(Math.abs(det)<.00001)continue
          const v=eye.clone().sub(p),u=v.dot(h)/det,k=v.cross(e),w=dir.dot(k)/det
          const depth=f.dot(k)/det,front=center.distanceTo(eye)
          if(u>=0&&w>=0&&u+w<=1&&depth>front+.1)return {x,y,front,back:depth}
        }
      }
      return null
    }.toString()+')()')
    assert.ok(occluded,'Reference view lacks an occluded sample')
    await click(occluded.x,occluded.y);await delay(120);assert.equal(await evaluate(hasTrip),false);report.occlusion=occluded
    report.orbitViews=[]
    for(const shift of [0,11,-18]){
      await evaluate("document.querySelector('.viewport').focus()")
      for(let i=0;i<Math.abs(shift);i++){const k=shift>0?'ArrowRight':'ArrowLeft';await key(k,true);await key(k,false)}
      await delay(500);const point=await facade('F04');report.orbitViews.push({point,pose:await pose()})
      await arrive('F04');await exit()
    }
    await call('Emulation.setTouchEmulationEnabled',{enabled:true})
    const [sample]=await candidates('F04'),points=d=>[{x:sample.x-d,y:sample.y,id:1},{x:sample.x+d,y:sample.y,id:2}]
    const beforePinch=await pose()
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(12)})
    for(const d of [16,20,25,30])await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)})
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(400)
    report.pinch=Math.hypot(...(await pose()).map((v,i)=>v-beforePinch[i]))
    assert.ok(Number.isFinite(report.pinch));assert.equal(await evaluate(hasTrip),false)
    await call('Emulation.setTouchEmulationEnabled',{enabled:false})
    const door=await evaluate("(()=>{const n=qaScene.getObjectByName('Exterior_Entrance_Left'),v=n.localToWorld(n.position.clone().set(0,1.3,.044)).project(qaCamera);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]})()")
    await click(...door);await waitFor(ready)
    report.physicalEntrance=await pose()
    await directory('F06');report.roof=await arrive('F06')
    await directory('F02');report.replanned=await arrive('F02')
    await hold('KeyW',450);report.afterHandoff=await pose()
    assert.ok(Math.hypot(report.afterHandoff[0]-report.replanned[0],report.afterHandoff[2]-report.replanned[2])>.3)
    await selector('.directory-toggle');await shot('interior-directory')
    return
  }
  if(film)await call('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:mobile?390:1440,maxHeight:mobile?844:900,everyNthFrame:2})
  if(mobile)await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  if(device==='nav-interior'){
    await selector('.hero-copy button');await waitFor(ready)
    // Keyboard activation must reveal an actionable directory without pausing the player.
    await evaluate("document.querySelector('.directory-toggle').focus()")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await key('Enter',false)
    await waitFor("!!document.querySelector('[data-floor]')");await selector('.directory-toggle')
  }
  const stops=device==='nav-exterior'?(process.env.TOWER_QA_STOPS?.split(',') ?? ['F01','F02','F03','F04','F05','F06']):device==='nav-interior'?['F06','F02','F05','F03','F04','F01']:mobile?['F05','F03']:['F03']
  for(const [index,id] of stops.entries()){
    const exterior=await evaluate("document.querySelector('main').dataset.phase==='exterior'")
    if(exterior){
      if(index%2){await evaluate("document.querySelector('.viewport').focus()");await key('ArrowRight',true);await key('ArrowRight',false);await delay(240)}
      if(index===0&&!mobile){
        const [pt]=await candidates(id);if(!pt)throw Error('No glass samples')
        await mouse('mousePressed',pt.x,pt.y,1);await mouse('mouseMoved',pt.x+18,pt.y,1);await mouse('mouseReleased',pt.x+18,pt.y)
        await delay(280);assert.equal(await evaluate(hasTrip),false)
      }
      const pt=await facade(id);report.selected??=[];report.selected.push({id,pt,camera:await pose()})
      if(film)await shot(mobile?'touch-facade':'facade-selection')
      assert.ok(await evaluate(hasTrip))
    }else await directory(id)
    assert.equal(await evaluate("!!document.querySelector('[data-visit],.still-arrival')"),false)
    const end=await arrive(id);report.journeys.push({id,exterior,end});await persist()
    if(film){await shot(mobile?'touch-arrival':'guided-arrival');await delay(400)}
    if(device==='nav-exterior'&&index<stops.length-1)await exit()
  }
  if(film){await call('Page.stopScreencast');report.recording=await encode(frames,output+(mobile?'touch-navigation.webm':'facade-journey.webm'))}
}
