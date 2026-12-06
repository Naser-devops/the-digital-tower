import {spawn} from 'node:child_process'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import assert from 'node:assert/strict'

export async function encode(frames,file){
  const ffmpeg=path.join(process.env.LOCALAPPDATA,'ms-playwright','ffmpeg-1013','ffmpeg-win64.exe')
  const proc=spawn(ffmpeg,['-y','-loglevel','error','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','8','-b:v','3200k','-pix_fmt','yuv420p',file],{windowsHide:true,stdio:['pipe','ignore','inherit']})
  const ended=once(proc,'exit')
  let count=0
  for(let i=0;i<frames.length;i++){
    const end=i+1===frames.length?count+8:Math.round((frames[i+1].time-frames[0].time)*24)
    for(;count<end;count++)if(!proc.stdin.write(frames[i].data))await once(proc.stdin,'drain')
  }
  proc.stdin.end();assert.equal((await ended)[0],0)
  return {frames:count,seconds:count/24}
}
export async function testLift({device,report,go,url,outside,ready,evaluate,waitFor,button,pose,mouse,touch,key,hold,shot,call,delay,output,frames}){
  if(device==='lift-still'){
    await go(pathToFileURL(path.resolve(output,'panoramic-journey.webm')).href)
    await waitFor("document.querySelector('video')?.readyState>=2")
    { const t=7.2
      await evaluate(`(async()=>{const v=document.querySelector('video');v.controls=false;v.pause();v.style.cssText='position:fixed;inset:0;width:100vw;height:100vh';await new Promise(ok=>{v.onseeked=ok;v.currentTime=${t}});await new Promise(requestAnimationFrame)})()`)
      await shot('cabin-interior')
    }
    return
  }
  if(device.endsWith('playback')){
    const portrait=device==='lift-touch-playback'
    await go(pathToFileURL(path.resolve(output,portrait?'touch-round-trip.webm':'panoramic-journey.webm')).href)
    await waitFor("!!document.querySelector('video')")
    report.decoded=await evaluate(`(async()=>{const v=document.querySelector('video');v.muted=true;v.pause();v.currentTime=0;v.playbackRate=2;
      await v.play();await new Promise((resolve,reject)=>{v.onended=resolve;v.onerror=reject});return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames}})()`)
    assert.equal(report.decoded.width,portrait?390:1440);assert.ok(report.decoded.frames>300)
    return
  }
  const portraitFilm=device==='lift-touch-film',mobile=device==='lift-mobile'||portraitFilm,film=device==='lift-film'
  await go(url);await waitFor(outside);await button('Explore↗');await waitFor(ready)
  await waitFor("performance.getEntriesByName('tower-ready').length")
  report.bundle=await evaluate("document.querySelector('script[type=module]').src")
  if(mobile)await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  const dims=await evaluate('[innerWidth,innerHeight]')
  // Steer through the normal drag-look handlers using the measured camera direction.
  async function look(x,y,z){
    for(let i=0;i<8;i++){
      const [p,d]=await evaluate('[qaCamera.position.toArray(),qaCamera.getWorldDirection(qaCamera.position.clone()).toArray()]')
      const yaw=Math.atan2(x-p[0],p[2]-z)-Math.atan2(d[0],-d[2])
      const dx=Math.atan2(Math.sin(yaw),Math.cos(yaw))/.004
      const dy=(Math.asin(d[1])-Math.atan2(y-p[1],Math.hypot(x-p[0],z-p[2])))/.004
      if(Math.hypot(dx,dy)<2)return
      const sx=dims[0]/2,sy=dims[1]*.42
      const ex=sx+Math.max(-sx*.85,Math.min(sx*.85,dx)),ey=sy+Math.max(-sy*.8,Math.min(sy*.8,dy))
      if(mobile){await touch('touchStart',sx,sy);await touch('touchMove',ex,ey);await touch('touchEnd')}
      else{await mouse('mousePressed',sx,sy,1);await mouse('mouseMoved',ex,ey,1);await mouse('mouseReleased',ex,ey)}
    }
  }
  async function walk(x,z){
    for(let i=0;i<12;i++){
      const p=await pose(),dist=Math.hypot(p[0]-x,p[2]-z)
      if(dist<.18)return
      await look(x,p[1],z)
      const ms=Math.max(90,Math.min(1500,dist/2.25*1000))
      if(mobile){
        const pt=await evaluate("(()=>{const r=document.querySelector('[aria-label=\"Walk forward\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
        await touch('touchStart',...pt);await delay(ms);await touch('touchEnd');await delay(180)
      }else await hold('KeyW',ms)
    }
    throw Error('Walking stalled toward '+[x,z]+' at '+await pose())
  }
  async function pressMesh(name){
    const p=await evaluate("qaScene.getObjectByName("+JSON.stringify(name)+").getWorldPosition(qaCamera.position.clone()).toArray()")
    await look(...p)
    const [x,y]=await evaluate("(()=>{const p=qaScene.getObjectByName("+JSON.stringify(name)+").getWorldPosition(qaCamera.position.clone()).project(qaCamera);return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]})()")
    if(mobile){await touch('touchStart',x,y);await touch('touchEnd')}
    else{await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y)}
  }
  const elevation=[0,5,9,13,17,21]
  async function untilOpen(floor,attempts=240){
    const expr="Math.abs(qaScene.getObjectByName('Elevator_F0"+floor+"_Door_Left').position.z+5.825)<.001"
    for(let i=0;i<attempts;i++){if(await evaluate(expr))return;await delay(125)}
    throw Error('Doors did not open at F0'+floor+' · '+await evaluate('document.body.innerText.slice(-160)')+' · '+await pose())
  }
  if(film||portraitFilm)await call('Page.startScreencast',{format:'jpeg',quality:84,maxWidth:portraitFilm?390:1440,maxHeight:portraitFilm?844:900,everyNthFrame:2})
  await walk(4.55,-6.7)
  await look(3.745,1.19,-7.765)
  if(film)await shot('landing-call')
  await pressMesh('Lift_Call_F01');await untilOpen(1)
  if(device==='lift-interlocks'){
    // Approach the live closing doorway from the lobby. The capsule enters the
    // manifest sensor before contact with either moving leaf.
    await look(2.1,1.65,-6.7)
    const z="qaScene.getObjectByName('Elevator_F01_Door_Left').position.z"
    await waitFor(z+"< -5.84 && "+z+"> -6.4")
    await walk(3.52,-6.7)
    await untilOpen(1)
    await delay(1400)
    assert.ok(Math.abs(await evaluate(z)+5.825)<.001)
    report.obstruction={eye:await pose(),leafZ:await evaluate(z)}
    await walk(2.27,-6.7)
    await key('Digit6',true);await key('Digit6',false)
    await waitFor("qaScene.getObjectByName('Elevator_Cabin').position.y>.4")
    const start=await pose()
    await look(-30,start[1],-9)
    await hold('KeyD',220)
    const moved=await pose()
    assert.ok(moved[1]>start[1]&&Math.hypot(moved[0]-start[0],moved[2]-start[2])>.15,'Passenger movement during travel')
    report.travelWalk={start,moved}
    await key('Escape',true);await key('Escape',false)
    await button('Reset to reception')
    await waitFor(ready)
    const returned=await pose()
    assert.ok(Math.abs(returned[0]-10.5)<.02&&Math.abs(returned[1]-1.65)<.03)
    await walk(4.5,-6.7);await pressMesh('Lift_Call_F01')
    await untilOpen(1,650)
    report.remoteReturn={recovered:returned,waiting:await pose(),height:await evaluate("qaScene.getObjectByName('Elevator_Cabin').position.y")}
    return
  }
  await walk(2.2,-6.7)
  await look(2.64,1.4,-5.64)
  if(film)await shot('cabin-controls')
  await evaluate(`window.tripSamples=[];window.tripSampling=true;
    (function sample(t){if(!window.tripSampling)return;const c=qaScene.getObjectByName('Elevator_Cabin'),a=qaCamera.position;
    const status=document.querySelector('.lift-controls [role=status]')?.textContent||'';tripSamples.push([t,c.position.y,a.y,a.x,a.z,status]);requestAnimationFrame(sample)})(performance.now())`)
  const allFloors=!film&&!mobile
  const stops=film?[6]:mobile?[2,1]:[6,1,2,3,4,5,6]
  report.trips=[]
  for(const dest of stops){
    const from=await evaluate("qaScene.getObjectByName('Elevator_Cabin').position.y")
    await pressMesh('Lift_Select_F0'+dest)
    await look(-50,from+2,-11)
    if(!mobile)await hold('KeyD',180)
    if(allFloors&&report.trips.length===0){
      await waitFor("qaScene.getObjectByName('Elevator_Cabin').position.y>1")
      await key('Escape',true);await key('Escape',false)
      const paused=await evaluate("qaScene.getObjectByName('Elevator_Cabin').position.y")
      await delay(450)
      assert.equal(await evaluate("qaScene.getObjectByName('Elevator_Cabin').position.y"),paused)
      await button('Resume exploration')
      report.pauseAt=paused
    }
    if(film){await waitFor("qaScene.getObjectByName('Elevator_Cabin').position.y>9");await shot('panoramic-cabin')}
    await untilOpen(dest)
    const arrived=await pose()
    assert.ok(Math.abs(arrived[1]-elevation[dest-1]-1.65)<.10,'Passenger alignment '+arrived)
    await walk(4.45,-6.7)
    await look(3.5,elevation[dest-1]+2.35,-6.7)
    if(film)await shot('rooftop-arrival')
    report.trips.push({dest,arrived,exited:await pose()})
    if(report.trips.length<stops.length){
      await waitFor("Math.abs(qaScene.getObjectByName('Elevator_F0"+dest+"_Door_Left').position.z+6.525)<.001")
      await look(3.745,elevation[dest-1]+1.19,-7.765)
      if(mobile)await pressMesh('Lift_Call_F0'+dest)
      else{await key('KeyE',true);await key('KeyE',false)}
      await untilOpen(dest);await walk(2.2,-6.7)
    }
  }
  report.frames=await evaluate(`(()=>{tripSampling=false;const buckets={travel:[],doors:[],arrival:[],exploration:[]};let error=0;
    for(let i=1;i<tripSamples.length;i++){const [t,y,eye,x]=tripSamples[i],prev=tripSamples[i-1];
    const moving=y!==prev[1];const phase=moving?'travel':/Opening|Closing/.test(tripSamples[i][5])?'doors':x>3.55?'exploration':'arrival';buckets[phase].push(t-prev[0]);if(moving&&x<3.05)error=Math.max(error,Math.abs(eye-y-1.65))}
    const stats={};for(const [name,ms] of Object.entries(buckets)){ms.sort((a,b)=>a-b);stats[name]={frames:ms.length,fps:1000*ms.length/ms.reduce((a,b)=>a+b,0),p95:ms[Math.floor(ms.length*.95)]}}return {...stats,maxCameraOffset:error}})()`)
  if(film||portraitFilm){await call('Page.stopScreencast');report.recording=await encode(frames,output+(portraitFilm?'touch-round-trip.webm':'panoramic-journey.webm'))}
}
