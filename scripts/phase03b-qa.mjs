import {spawn} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {once} from 'node:events'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const [device='desktop',preference='nvidia']=process.argv.slice(2)
const revision=process.argv[4]||'after'
const output=(process.env.TOWER_QA_DIR||'qa/phase03b/'+revision)+'/'
const profile = await mkdtemp(path.join(tmpdir(),'digital-tower-qa-'))
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  ...(process.env.TOWER_QA_HEADED?['--window-position=60,60','--window-size=1024,760','--disable-features=CalculateNativeWinOcclusion','--disable-backgrounding-occluded-windows']:['--headless=new']),'--remote-debugging-port=0','--disable-extensions','--no-first-run',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--user-data-dir='+profile, preference==='nvidia'?'--force-high-performance-gpu':'--force-low-power-gpu',
  ...(process.env.TOWER_ANGLE ? ['--use-angle='+process.env.TOWER_ANGLE] : []),
  'about:blank'
], {windowsHide:true,stdio:'ignore'})
let socket
try {
  let port,endpoint
  for(let i=0;i<160;i++) {
    try { [port,endpoint]=(await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);break } catch {await delay(250)}
  }
  if(!port) throw Error('Chrome did not expose the isolated QA session')
  socket=new WebSocket('ws://127.0.0.1:'+port+endpoint)
  await once(socket,'open')
  let id=0,session
  const pending=new Map(),errors=[]
  const film=device==='film',frames=[]
  socket.onmessage=({data})=>{
    const m=JSON.parse(data)
    if(m.method==='Page.screencastFrame'){
      frames.push({time:m.params.metadata.timestamp,data:Buffer.from(m.params.data,'base64')})
      void call('Page.screencastFrameAck',{sessionId:m.params.sessionId})
    }
    if(m.id && pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value??a.description).join(' '))
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)
  }
  function call(method,params={},page=true){
    const request={id:++id,method,params}
    if(page)request.sessionId=session
    const deadline=AbortSignal.timeout(240000)
    return new Promise((resolve,reject)=>{
      const expired=()=>reject(Error(method+' timed out'))
      deadline.addEventListener('abort',expired,{once:true})
      pending.set(id,m=>{deadline.removeEventListener('abort',expired);if(m.error)reject(Error(method+" "+JSON.stringify(m.error)));else resolve(m.result)})
      socket.send(JSON.stringify(request))
    })
  }
  const {targetInfos}=await call('Target.getTargets',{},false)
  session=(await call('Target.attachToTarget',{targetId:targetInfos.find(t=>t.type==='page').targetId,flatten:true},false)).sessionId
  const evaluate=async expression=>{
    const r=await call('Runtime.evaluate',{expression,userGesture:true,awaitPromise:true,returnByValue:true})
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
    return r.result.value
  }
  await call('Runtime.enable')

  const report={device,preference,errors,loads:[]}
  const persist=()=>writeFile(output+device+'-'+preference+'.json',JSON.stringify(report,null,2))
  const go=async url=>{const nav=await call('Page.navigate',{url});if(nav.errorText)throw Error(nav.errorText)}
  const waitFor=async condition=>{
    for(let i=0;i<800;i++){
      if(errors.length)throw Error(errors.join('\n').slice(0,3000))
      const alert=await evaluate("document.querySelector('[role=alert]')?.textContent");if(alert)throw Error(alert)
      if(await evaluate(condition))return
      await delay(150)
    }
    throw Error('Timed out: '+condition+' '+await evaluate("JSON.stringify({phase:document.querySelector('main')?.dataset.phase,mode:document.querySelector('main')?.dataset.walk,focus:document.activeElement?.className,marks:performance.getEntriesByType('mark').slice(-8).map(m=>m.name)})"))
  }
  const shot=async name=>{
    const r=await call('Page.captureScreenshot',{format:'jpeg',quality:94})
    await writeFile(output+name+'.jpg',Buffer.from(r.data,'base64'))
  }
  const metrics=async(width,height,deviceScaleFactor,mobile=false)=>{
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile})
    await call('Emulation.setTouchEmulationEnabled',{enabled:mobile})
  }
  await call('Page.enable')
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.__THREE_DEVTOOLS__=new EventTarget();
    __THREE_DEVTOOLS__.addEventListener('observe',({detail:o})=>{
      if(o.isWebGLRenderer){
        window.qaRenderer=o;
        if(window.qaCompileTimes===undefined)window.qaCompileTimes=[];
        const compile=o.compileAsync.bind(o);
        o.compileAsync=async(...args)=>{
          const start=performance.now();
          try{return await compile(...args)}
          finally{qaCompileTimes.push({start,ms:performance.now()-start})}
        }
      }
      if(o.isScene)o.addEventListener('childadded',()=>{if(o.children.some(c=>c.isDirectionalLight)){
        window.qaScene=o;o.onAfterRender=(r,s,c)=>window.qaCamera=c;
      }})
    })`})
  const mobile=device==='mobile'||device==='lift-mobile'||device==='lift-touch-film'||device==='nav-touch'||device==='exhibit-touch'
  await metrics(mobile?390:1440,mobile?844:900,mobile?1.5:1,mobile)
  const url=process.env.TOWER_QA_URL||'http://127.0.0.1:4186/'
  const key=(code,down)=>call('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:code.startsWith('Key')?code.slice(3).toLowerCase():code,code})
  const hold=async(code,ms)=>{await key(code,true);await delay(ms);await key(code,false);await delay(250)}
  const pose=()=>evaluate('qaCamera.position.toArray()')
  const phase=()=>evaluate("document.querySelector('main').dataset.phase")
  const button=async(label)=>evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==="+JSON.stringify(label)+" || (b.textContent==='Enter the Tower↗' && "+JSON.stringify(label)+"==='Explore↗')).click()")
  const mouse=(type,x,y,buttons=0)=>call('Input.dispatchMouseEvent',{type,x,y,buttons,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})})
  const touch=(type,x,y)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
  const ready="document.querySelector('main')?.dataset.walk==='walking'"
  const outside="document.querySelector('main')?.dataset.phase==='exterior' && !!document.querySelector('.hero-copy button')"
  const loadMarks=()=>evaluate("Object.fromEntries(performance.getEntriesByType('mark').filter(m=>['tower-shell','tower-ready','entrance-prewarmed','player-prepared'].includes(m.name)).map(m=>[m.name,m.startTime]))")
  const leave=async()=>{await button('Pause');await waitFor("document.querySelector('main').dataset.walk==='paused'");await button('Return to exterior');await waitFor(outside)}
  async function doorPoint(){
    return evaluate("(()=>{const n=qaScene.getObjectByName('Exterior_Entrance_Left'),p=n.position.clone().set(0,1.3,.044);n.localToWorld(p);p.project(qaCamera);return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]})()")
  }
  if(film)await call('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:1440,maxHeight:900,everyNthFrame:2})
  await call('Page.bringToFront')
    async function orbit(n){
      return evaluate(`(async()=>{const c=document.querySelector('canvas'),next=()=>new Promise(requestAnimationFrame),send=(el,type,x)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'mouse',pointerId:1,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:190}));const stamps=[];send(c,'pointerdown',350);await next();const start=qaRenderer.info.render.frame;for(let i=0;i<=${n};i++){send(document,'pointermove',350+Math.round(60*Math.sin(i/38)));stamps.push(await next())}send(document,'pointerup',350+Math.round(60*Math.sin(${n}/38)));const ms=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);const windows=[];for(let i=0;i+360<stamps.length;i+=360)windows.push(360000/(stamps[i+360]-stamps[i]));return {windows,intervals:${n},p50:ms[Math.floor(.5*ms.length)],p99:ms[Math.floor(.99*ms.length)],fps:${n}*1000/(stamps.at(-1)-stamps[0]),p95:ms[Math.floor(.95*ms.length)],max:ms.at(-1),rendered:qaRenderer.info.render.frame-start}})()`)
    }

  if(device.startsWith('exhibit-')){
    const {testExhibitions}=await import('./phase06-browser.mjs')
    await testExhibitions({device,report,call,go,url,outside,ready,waitFor,button,delay,evaluate,key,mouse,touch,shot,output,frames,persist})
  }else if(device.startsWith('nav-')){
    const {testNavigation}=await import('./phase05-browser.mjs')
    await testNavigation({device,report,go,url,outside,ready,evaluate,waitFor,pose,mouse,touch,key,hold,shot,call,delay,output,frames,persist})
  }else if(device.startsWith('lift-')){
    const {testLift}=await import('./phase04-browser.mjs')
    await testLift({device,report,go,url,outside,ready,evaluate,waitFor,button,pose,mouse,touch,key,hold,shot,call,delay,output,frames})
  }else if(device==='sustain'){
    await go(url);await waitFor(outside);await waitFor("performance.getEntriesByName('tower-ready').length")
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.gpu=await evaluate("(()=>{const g=qaRenderer.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()")
    const log=[],monitor=spawn('nvidia-smi.exe',['--query-gpu=timestamp,pstate,temperature.gpu,clocks.gr,utilization.gpu,memory.used,power.draw','--format=csv','-l','1'],{windowsHide:true,stdio:['ignore','pipe','ignore']})
    monitor.stdout.on('data',d=>log.push(d))
    try{
      report.orbit=await orbit(3600)
      await button('Explore↗');await waitFor(ready);await key('ArrowRight',true)
      report.interior=await evaluate(`(async()=>{
        const times=[];for(let i=0;i<=2400;i++)times.push(await new Promise(requestAnimationFrame))
        const delta=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
        return {intervals:2400,fps:2400000/(times.at(-1)-times[0]),p50:delta[1200],p95:delta[2280],max:delta.at(-1)}
      })()`)
      await key('ArrowRight',false)
    }
    finally{monitor.kill();await writeFile(output+'sustained-device.csv',Buffer.concat(log))}
  }else if(device==='trajectory'){
    await go(url);await waitFor(outside);await waitFor("performance.getEntriesByName('tower-ready').length")
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.trajectory=await evaluate(`(async()=>{
      const c=qaCamera.clone(),r=qaRenderer,scene=qaScene;
      const x=16.5,z=42.5,radius=Math.hypot(x,z),start=Math.atan2(x,z)
      c.fov=40;c.near=.035;c.setViewOffset(1440,900,-.178*1440,-.008*900,1440,900);c.updateProjectionMatrix()
      const g=r.getContext(),debug=g.getExtension('WEBGL_debug_renderer_info'),times=[]
      let draws=0,triangles=0;
      for(let i=-120;i<=360;i++){
        const theta=start+.38*Math.sin(i*Math.PI/90)
        c.position.set(9+radius*Math.sin(theta),9.8,-6+radius*Math.cos(theta));c.lookAt(9,12,-6);
        const stamp=await new Promise(resolve=>requestAnimationFrame(t=>{r.render(scene,c);resolve(t)}))
        if(i>=0)times.push(stamp)
        if(i>0){draws+=r.info.render.calls;triangles+=r.info.render.triangles}
      }
      const d=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
      return {gpu:g.getParameter(debug.UNMASKED_RENDERER_WEBGL),size:[g.drawingBufferWidth,g.drawingBufferHeight],frames:360,calls:draws/360,triangles:triangles/360,fps:360000/(times.at(-1)-times[0]),p50:d[180],p95:d[342],max:d.at(-1)}
    })()`)
  }else if(device==='timings'){
    const {transparentCoverage}=await import('./phase03c-profile.mjs')
    await call('Performance.enable')
    for(let i=0;i<2;i++){
      await go(url);await waitFor(outside)
      await waitFor("performance.getEntriesByName('tower-ready').length")
      report.loads.push(await loadMarks())
      ;(report.shaderCompile??=[]).push(await evaluate('qaCompileTimes'))
      if(i===0)await go('about:blank')
    }
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.coverage=await evaluate('('+transparentCoverage.toString()+')()')
    await orbit(120)
    const counters=async()=>Object.fromEntries((await call('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
    const start=await counters()
    report.orbit=await orbit(360)
    const end=await counters()
    report.mainThread=Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'].map(k=>[k,end[k]-start[k]]))
    await button('Explore↗');await waitFor(ready);await button('Pause')
    // The forward path on the fixed 60 Hz controller ends at different frames on slow machines.
    // Use the same camera positions for a separate deterministic interior rendering sample.
    report.reception=await evaluate(`(async()=>{
      const c=qaCamera.clone(),times=[],origin=[10.5,1.65,-6.7];
      for(let i=0;i<=240;i++){
        const t=i/240;
        c.position.set(origin[0]+Math.sin(t*2*Math.PI)*.7,origin[1],origin[2]-1.1*t);
        c.lookAt(10.5+Math.sin(t*2*Math.PI)*3,1.68,-12);
        times.push(await new Promise(resolve=>requestAnimationFrame(stamp=>{qaRenderer.render(qaScene,c);resolve(stamp)})));
      }
      const d=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
      return {intervals:240,fps:240000/(times.at(-1)-times[0]),p50:d[120],p95:d[228],max:d.at(-1)}
    })()`)
  }else if(device==='profile'){
    const {profileScene}=await import('./phase03c-profile.mjs')
    await go(url);await waitFor(outside)
    await waitFor("performance.getEntriesByName('district-complete').length || qaScene.children.filter(c=>c.isGroup&&c.visible).length>=9")
    await delay(800)
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.profile=await evaluate('('+profileScene.toString()+')()')
    await shot('exterior');report.orbit=await orbit(360);report.loads.push(await loadMarks())
    await button('Explore↗');await waitFor(ready)
    const poses=JSON.parse(await readFile('src/tower/views.json','utf8'));report.poses=[]
    for(let i=1;i<=6;i++){
      const p=poses[i]
      await evaluate('('+function(p){
        const c=qaCamera.clone()
        c.position.fromArray(p.position);c.lookAt(c.position.clone().add(c.position.clone().fromArray(p.direction)))
        c.updateMatrixWorld()
        const texture=qaRenderer.domElement
        qaRenderer.render(qaScene,c)
        return texture.toDataURL('image/jpeg',.96)
      }.toString()+')('+JSON.stringify(p)+')').then(uri=>writeFile(output+'F0'+i+'.jpg',Buffer.from(uri.split(',')[1],'base64')))
      report.poses.push(p)
    }
  }else if(device==='routes'){
    await go(url);await waitFor(outside)
    const direction=()=>evaluate('qaCamera.getWorldDirection(qaCamera.position.clone()).toArray()')
    const starts=[]
    for(const turns of [80,-108]){
      await evaluate(`(async()=>{const v=document.querySelector('.viewport');v.focus();for(let i=0;i<${Math.abs(turns)};i++){v.dispatchEvent(new KeyboardEvent('keydown',{key:'${turns>0?'ArrowRight':'ArrowLeft'}',bubbles:true}));await new Promise(requestAnimationFrame)}})()`)
      await delay(500)
      const origin=await pose()
      await evaluate("document.querySelector('.viewport').focus()")
      if(!await evaluate("document.activeElement.matches('.viewport')"))throw Error('Viewport failed to acquire keyboard focus')
      console.log('Testing keyboard approach from '+turns+' orbit increments')
      await key('Enter',true);await key('Enter',false)
      await waitFor("document.querySelector('main')?.dataset.phase==='entering'")
      const first=await pose()
      if(turns<0){await delay(450);await button('Skip approach')}
      await waitFor(ready)
      const end=await pose(),forward=await direction()
      if(dist(end,[10.5,1.65,-6.7])>.02||forward[2]>-.98)throw Error('Orbit entry failed')
      await leave();await delay(300)
      const returned=await pose()
      starts.push({origin,first,end,forward,returned,errorMetres:dist(origin,returned),skipped:turns<0})
      if(dist(origin,returned)>.08)throw Error('Visitor orbit lost on return')
    }
    report.approaches=starts
    await metrics(390,844,1.5,true)
    await delay(300)
    const prior=await pose()
    const points=d=>[{x:165-d,y:350,id:1},{x:225+d,y:350,id:2}]
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(0)})
    for(let d=5;d<=35;d+=5)await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)})
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(450)
    report.pinchMetres=dist(prior,await pose())
    if(await phase()!=='exterior'||report.pinchMetres<.2)throw Error('Pinch zoom failed')
  }else if(device==='probe'){
    await go('http://127.0.0.1:5193/?captureProbe');await waitFor(outside)
    const levels=await evaluate(`(()=>{
      let texture;qaScene.traverse(n=>{if(n.material?.name==='V2 Flamed Plaza Granite')texture=n.material.envMap})
      if(!texture?.isPMREMTexture)throw Error('Calibrated plaza probe missing')
      const g=qaRenderer.getContext(),fb=g.createFramebuffer(),old=g.getParameter(g.FRAMEBUFFER_BINDING)
      const gpu=qaRenderer.properties.get(texture).__webglTexture,levels=[]
      try{
        g.bindFramebuffer(g.FRAMEBUFFER,fb)
        for(let mip=0;mip<texture.mipmaps.length;mip++){
          const size=texture.mipmaps[mip].width,faces=[]
          for(let face=0;face<6;face++){
            g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_CUBE_MAP_POSITIVE_X+face,gpu,mip)
            if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Incomplete probe face')
            const data=new Uint16Array(size*size*4)
            g.readPixels(0,0,size,size,g.RGBA,g.HALF_FLOAT,data)
            if(data.some(v=>(v&0x7c00)===0x7c00))throw Error('Non-finite plaza reflection at level '+mip+' face '+face)
            if(g.getError()!==g.NO_ERROR||!data.some((v,i)=>i%4!==3&&v))throw Error('Empty or unreadable HDR probe face')
            const bytes=new Uint8Array(data.buffer);let binary=''
            for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
            faces.push(btoa(binary))
          }
          levels.push(faces)
        }
      }finally{g.bindFramebuffer(g.FRAMEBUFFER,old);g.deleteFramebuffer(fb)}
      return levels
    })()`)
    const outputFaces=[]
    for(const faces of levels){
      for(const face of [1,0,2,3,4,5]){
        const raw=Buffer.from(faces[face],'base64'),size=Math.sqrt(raw.length/8),oriented=Buffer.alloc(raw.length)
        for(let row=0;row<size;row++)for(let x=0;x<size;x++){
          const i=(row*size+x)*8,j=(row*size+size-1-x)*8
          raw.copy(oriented,j,i,i+8)
        }
        outputFaces.push(oriented)
      }
    }
    const compressed=gzipSync(Buffer.concat(outputFaces),{level:9})
    await writeFile('public/identity/plaza-reflection.rgba16f.gz',compressed)
    report.probe={levels:levels.length,compressedBytes:compressed.length}
  }else if(device==='bench'){
    await go(url);await waitFor(outside)
    await go('about:blank');await go(url);await waitFor(outside)
    await delay(400)
    report.matchedOrbit=await orbit(360)
    report.render=await evaluate("({canvas:[qaRenderer.domElement.width,qaRenderer.domElement.height],camera:qaCamera.position.toArray(),calls:qaRenderer.info.render.calls,triangles:qaRenderer.info.render.triangles,programs:qaRenderer.info.programs.length,textures:qaRenderer.info.memory.textures})")
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.gpu=await evaluate("(()=>{const g=qaRenderer.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()")
  }else if(device==='playback'){
    await go('http://127.0.0.1:5193/'+output+'film-nvidia.json')
    report.video=await evaluate(`(async()=>{const v=document.createElement('video');v.src='/${output}complete-experience.webm';v.muted=true;v.playbackRate=3;await v.play();await new Promise((resolve,reject)=>{v.onended=resolve;v.onerror=reject});return {seconds:v.currentTime,width:v.videoWidth,height:v.videoHeight,frames:v.getVideoPlaybackQuality().totalVideoFrames}})()`)
    if(report.video.width!==1440||report.video.seconds<15||report.video.frames<300)throw Error('Incomplete screencast')
  }else if(device==='floors'){
    await go('http://127.0.0.1:5193/?playerQA');await waitFor(outside);await button('Explore↗');await waitFor(ready)
    const sample=()=>evaluate('towerPlayerQA.sample()')
    report.floors=[]
    for(const id of ['F01','F02','F03','F04','F05','F06']){
      await evaluate('towerPlayerQA.floor('+JSON.stringify(id)+')');await delay(200)
      const before=await sample();await hold('KeyW',1200);const after=await sample()
      if(after.eye[0]-before.eye[0]<1.8||!after.grounded)throw Error('Floor traversal failed '+id)
      await shot(process.env.TOWER_FULL_DISTRICT?'walk-'+id:id);report.floors.push({id,before,after})
    }
    report.probes=[]
    for(const [name,eye,target,duration,test] of [
      ['stair',[2.68,1.65,-8.68],[2.68,1.65,-12],2300,p=>p[1]>3.6],
      ['plaza',[10.5,.78,2.9],[10.5,.78,-1],2300,p=>p[1]>1.63],
      ['lift',[5.3,6.65,-6.7],[2,6.65,-6.7],1800,p=>p[0]>3.35&&p[0]<4.1],
      ['facade',[15.8,10.65,-7],[20,10.65,-7],1800,p=>p[0]>17&&p[0]<17.85],
      ['sofa',[16.2,6.65,-10.57],[12,6.65,-10.57],1500,p=>p[0]>14.78&&p[0]<15.2],
      ['rooftop',[15.8,22.65,-7],[20,22.65,-7],1800,p=>p[0]<17.85&&p[1]>22]
    ]){
      await evaluate('towerPlayerQA.pose('+JSON.stringify(eye)+','+JSON.stringify(target)+')');await hold('KeyW',duration)
      const after=await sample();report.probes.push({name,after})
      if(!test(after.eye))throw Error('Browser boundary failed '+name)
    }
    await evaluate("towerPlayerQA.pose([7.35,1.65,-11.69],[7.35,1.92,-12.9])");await delay(350)
    report.target=(await sample()).hotspot;if(report.target!=='Hotspot_F01_Timeline')throw Error('Hotspot failed')
  }else{
  await go(url)
  if(revision==='after'&&!film){
    await waitFor("document.querySelector('main')?.dataset.phase==='exterior' && typeof qaCamera!=='undefined'")
    const start=await pose()
    await evaluate("document.querySelector('.viewport').focus()")
    await key('ArrowLeft',true);await key('ArrowLeft',false)
    await delay(150)
    const moved=await pose()
    await waitFor(outside);await delay(300)
    report.shellOrbit={start,moved,after:await pose()}
    if(dist(start,moved)<.05||dist(start,report.shellOrbit.after)<.05)throw Error('Shell orbit unavailable or overwritten')
    report.loads.push(await loadMarks())
    await go('about:blank');await go(url)
  }
  await waitFor("document.querySelector('main')?.dataset.phase==='exterior' && !!document.querySelector('.hero-copy button')")
  if(process.env.TOWER_FULL_DISTRICT&&!film)await waitFor("performance.getEntriesByName('district-complete').length")
  await shot(device+'-hero')
  if(revision==='before'){
    await evaluate("document.querySelector('.hero-copy button').click()")
    await waitFor("document.querySelector('main')?.dataset.walk==='ready'")
    await shot(device+'-reception')
    report.loads=await evaluate("performance.getEntriesByType('mark').filter(m=>m.name.startsWith('tower-')||m.name==='entrance-prewarmed').map(m=>[m.name,m.startTime])")
  }
  if(revision==='after'){
    report.loads.push(await loadMarks())
    report.bundle=await evaluate("document.querySelector('script[type=module]').src")
    report.adapter=await evaluate("(()=>{const g=qaRenderer.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()")
    report.overflow=await evaluate("document.documentElement.scrollWidth>innerWidth")
    const initial=await pose();await delay(450)
    if(dist(initial,await pose())>.002||report.overflow)throw Error('Exterior moved at rest or overflowed')
    if(!film){
      report.matchedOrbit=await orbit(mobile?240:360)
      await persist()
      await go(url);await waitFor(outside)
    }
    if(!film&&!mobile){
      const origin=await pose()
      await call('Input.dispatchMouseEvent',{type:'mouseWheel',x:850,y:410,deltaX:0,deltaY:-90})
      await delay(450)
      if(dist(origin,await pose())<.1)throw Error('Zoom failed')
    }
    await evaluate(`(()=>{const doors=[['Exterior_Entrance_Left','Collider_Entrance_Left'],['Exterior_Entrance_Right','Collider_Entrance_Right']].map(p=>p.map(n=>qaScene.getObjectByName(n)));window.audit={frames:0,error:0,moving:0};const tick=()=>{const phase=document.querySelector('main')?.dataset.phase;if(phase==='reception')return;if(phase==='entering'){audit.frames++;for(const [a,b] of doors)audit.error=Math.max(audit.error,a.position.distanceTo(b.position));let x=doors[0][0].position.x;if(x>8.211&&x<9.749)audit.moving++}requestAnimationFrame(tick)};tick()})()`)
    let [x,y]=await doorPoint()
    if(mobile){
      await touch('touchStart',x,y);await touch('touchMove',x+22,y);await touch('touchMove',x+32,y);await touch('touchEnd')
    }else{
      await mouse('mousePressed',x,y,1);await mouse('mouseMoved',x+24,y,1);await mouse('mouseReleased',x+24,y)
    }
    await delay(550)
    if(await phase()!=='exterior')throw Error('Drag started entrance')
    ;[x,y]=await doorPoint()
    if(mobile){
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      await touch('touchStart',x,y);await touch('touchEnd')
    }else{
      await mouse('mouseMoved',x,y)
      await waitFor("document.querySelector('.orbit-hint')?.textContent==='Walk through entrance'")
      await shot('desktop-entrance-highlight')
      await delay(400);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y)
    }
    await waitFor(ready)
    report.physical={position:await pose(),direction:await evaluate('qaCamera.getWorldDirection(qaCamera.position.clone()).toArray()'),locked:await evaluate('!!document.pointerLockElement'),events:await evaluate("performance.getEntriesByType('mark').filter(m=>/entry-|reception-arrival|first-person-control/.test(m.name)).map(m=>[m.name,m.startTime])")}
    if(dist(report.physical.position,[10.5,1.65,-6.7])>.02||report.physical.locked||report.physical.direction[2]>-.98)throw Error('Natural entry handoff failed')
    report.doors=await evaluate('audit');if(report.doors.error>1e-5||(!mobile&&!report.doors.moving))throw Error('Door synchronization failed')
    await shot(device+'-reception')
    if(mobile){
      await touch('touchStart',150,315);await touch('touchMove',190,319);await touch('touchEnd')
      const pt=await evaluate("(()=>{const b=document.querySelector('[aria-label=\"Walk forward\"]').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()")
      await touch('touchStart',...pt);await delay(850);await touch('touchEnd')
    }else{
      await mouse('mousePressed',700,440,1);await mouse('mouseMoved',635,440,1);await mouse('mouseReleased',635,440)
      await hold('KeyW',950);await hold('ArrowLeft',620);await hold('KeyW',800)
      if(!film){
        const lockButton=await evaluate("(()=>{const r=document.querySelector('.mouse-lock').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
        await mouse('mouseMoved',...lockButton);await mouse('mousePressed',...lockButton,1);await mouse('mouseReleased',...lockButton)
        await delay(400)
        report.explicitLock=await evaluate('!!document.pointerLockElement')
        if(!report.explicitLock)throw Error('Explicit pointer lock failed')
        await evaluate('document.exitPointerLock()');await waitFor("document.querySelector('main').dataset.walk==='paused'");await button('Resume exploration')
      }
    }
    report.walk=await pose()
    if(dist(report.walk,report.physical.position)<.3)throw Error('First-person movement failed')
    if(!film){
      await key('ArrowRight',true)
      report.interior=await evaluate(`(async()=>{const t=[];for(let i=0;i<=240;i++)t.push(await new Promise(requestAnimationFrame));const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);return {fps:240000/(t.at(-1)-t[0]),p50:d[120],p95:d[228],max:d.at(-1)}})()`)
      await key('ArrowRight',false)
    }
    await leave();await delay(500)
    if(film){
      await call('Page.stopScreencast')
      const target=output+'complete-experience.webm'
      const exe=path.join(process.env.LOCALAPPDATA,'ms-playwright','ffmpeg-1013','ffmpeg-win64.exe')
      const writer=spawn(exe,['-y','-loglevel','error','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','pipe:0','-an','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','7','-b:v','3600k','-pix_fmt','yuv420p',target],{windowsHide:true,stdio:['pipe','ignore','inherit']})
      const ended=once(writer,'exit')
      let slot=0
      for(let i=0;i<frames.length;i++){
        const until=i+1<frames.length?Math.round((frames[i+1].time-frames[0].time)*24):slot+10
        for(;slot<until;slot++)if(!writer.stdin.write(frames[i].data))await once(writer.stdin,'drain')
      }
      writer.stdin.end()
      if((await ended)[0])throw Error('Video encoding failed')
      report.recording={captured:frames.length,seconds:slot/24,frames:slot}
    }else{
      await evaluate("document.querySelector('.viewport').focus()")
      for(let i=0;i<22;i++){await key('ArrowRight',true);await key('ArrowRight',false)}
      await delay(200)
      report.otherOrbit=await pose()
      await evaluate("document.querySelector('.hero-copy button').focus()")
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await key('Enter',false)
      await waitFor(ready);report.direct=await pose()
      await leave()
      await key('ArrowRight',true)
      report.orbit=await evaluate(`(async()=>{const v=document.querySelector('.viewport'),times=[];for(let i=0;i<=240;i++){v.dispatchEvent(new KeyboardEvent('keydown',{key:i%90<45?'ArrowLeft':'ArrowRight',bubbles:true}));times.push(await new Promise(requestAnimationFrame))}const d=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);return {fps:240000/(times.at(-1)-times[0]),p50:d[120],p95:d[228],max:d.at(-1)}})()`)
      await key('ArrowRight',false)
    }
  }
  }
  await persist()
  console.log('Passed '+device+' '+revision)
  await call('Browser.close',{},false)
}finally{socket?.close();chrome.kill()}
