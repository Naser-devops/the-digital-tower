import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {encode} from './phase04-browser.mjs'

const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PATH||join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
const base='http://127.0.0.1:4305',out=process.env.TOWER_QA_DIR||'qa/release'
const browser=await chromium.launch({channel:'chrome',args:['--force-high-performance-gpu']})
const report={}
await mkdir(out,{recursive:true})
const image=async(page,name,fullPage=false)=>page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:90,fullPage})
const covers=['Aurelis','StackHouse','Velora','YallaCar','Taqweem','GymReserve','StudentHub']
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}})
 const page=await context.newPage(),errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
 await page.addInitScript(()=>{
   window.__THREE_DEVTOOLS__=new EventTarget()
   window.polishDraws={forward:0,reverse:0,violations:0}
   const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements
   gl.drawElements=function(...args){
     if(this.canvas.classList.contains('gallery-gl')&&window.observePolish){
       const speed=+this.canvas.dataset.velocity
       if(Math.abs(speed)>.18){
         const rect=this.canvas.getBoundingClientRect(),ratio=this.drawingBufferWidth/rect.width
         const [x,y,w,h]=this.getParameter(this.SCISSOR_BOX)
         const left=rect.left+x/ratio,right=left+w/ratio
         const bottom=rect.bottom-y/ratio,top=bottom-h/ratio
         const contained=[...document.querySelectorAll('.work-art')].some(art=>{
           const box=art.getBoundingClientRect()
           return box.left<=left+1&&box.right>=right-1&&box.top<=top+1&&box.bottom>=bottom-1
         })
         window.polishDraws[speed>0?'forward':'reverse']++
         if(!contained)window.polishDraws.violations++
       }
     }
     return draw.apply(this,args)
   }
   window.__THREE_DEVTOOLS__.addEventListener('observe',({detail:o})=>{
     if(o.isScene)o.addEventListener('childadded',()=>{
       if(o.children.some(c=>c.isDirectionalLight))o.onAfterRender=(_r,_s,c)=>{window.qaCamera=c}
     })
   })
 })
 await page.goto(base)
 const enter=page.getByRole('button',{name:'Enter the Tower'})
 await enter.waitFor({timeout:120000})
 await page.evaluate(()=>document.fonts.ready)
 await image(page,'desktop-tower')
 const tower=await page.locator('.viewport canvas').elementHandle()
 const pose=()=>page.evaluate(()=>[...window.qaCamera.position.toArray(),...window.qaCamera.quaternion.toArray()])
 const startPose=await pose()
 await page.mouse.move(970,430)
 await page.mouse.down()
 await page.mouse.move(1015,440,{steps:8})
 await page.mouse.up()
 await page.waitForTimeout(1600)
 const parked=await pose()
 assert.notDeepEqual(parked,startPose)

 const cdp=await context.newCDPSession(page),frames=[]
 cdp.on('Page.screencastFrame',frame=>{
   frames.push({time:frame.metadata.timestamp,data:Buffer.from(frame.data,'base64')})
   void cdp.send('Page.screencastFrameAck',{sessionId:frame.sessionId}).catch(()=>{})
 })
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:88,maxWidth:1440,maxHeight:900,everyNthFrame:2})
 const stagePosition=()=>page.evaluate(()=>({
   y:scrollY,heroTop:document.querySelector('.experience').getBoundingClientRect().top,
   sceneTop:document.querySelector('.viewport').getBoundingClientRect().top,
   workTop:document.querySelector('#work').getBoundingClientRect().top
 }))
 report.journey=[await stagePosition()]
 for(let i=0;i<11;i++){await page.mouse.wheel(0,60);await page.waitForTimeout(85);if(i===3||i===8)report.journey.push(await stagePosition())}
 await page.waitForFunction(()=>scrollY>500)
 report.journey.push(await stagePosition())
 for(const sample of report.journey){
   assert.ok(Math.abs(sample.y+sample.heroTop)<1)
   assert.ok(Math.abs(sample.y+sample.workTop-900)<1)
   assert.ok(sample.sceneTop>=sample.heroTop&&sample.sceneTop<=sample.heroTop+82)
 }
 const browsingPose=await pose()
 await image(page,'downward-transition')
 await page.mouse.wheel(0,580)
 await page.waitForFunction(()=>Number(document.querySelector('.gallery-gl')?.dataset.drawn)>0)
 const active=()=>page.evaluate(()=>{
   const canvas=document.querySelector('.gallery-gl'),pictures=[...document.querySelectorAll('.release-work .work-art img')]
   const drawn=pictures.filter(img=>img.dataset.gl==='1')
   return {draws:Number(canvas.dataset.drawn),owners:drawn.length,domVisible:drawn.filter(img=>getComputedStyle(img).opacity!=='0').length,
     canvas:[canvas.clientWidth,canvas.clientHeight],viewport:[document.documentElement.clientWidth,innerHeight],velocity:Number(canvas.dataset.velocity)}
 })
 report.normal=await active()
 assert.equal(report.normal.draws,report.normal.owners)
 assert.equal(report.normal.domVisible,0)
 assert.deepEqual(report.normal.canvas,report.normal.viewport)
 await page.locator('.work-project').first().hover()
 await page.waitForTimeout(480)
 await image(page,'gallery-hover')
 await page.evaluate(()=>window.observePolish=true)
 // Sample sustained motion across paint frames, including while high-resolution covers decode.
 for(let i=0;i<8;i++){
   await page.mouse.wheel(0,85)
   await page.waitForTimeout(30)
 }
 await page.waitForFunction(()=>window.polishDraws.forward>0,{},{timeout:6000})
 report.fast=await active()
 assert.equal(report.fast.draws,report.fast.owners)
 assert.equal(report.fast.domVisible,0)
 await image(page,'gallery-motion')
 for(let i=0;i<3;i++){
   await page.mouse.wheel(0,-220)
   await page.waitForTimeout(68)
 }
 await page.waitForFunction(()=>window.polishDraws.reverse>0,{},{timeout:6000})
 report.motion=await page.evaluate(()=>{window.observePolish=false;return window.polishDraws})
 assert.ok(report.motion.forward>0&&report.motion.reverse>0,JSON.stringify(report.motion))
 assert.equal(report.motion.violations,0)
 const art=page.locator('.work-art').last()
 await art.scrollIntoViewIfNeeded()
 await page.waitForTimeout(550)
 report.centering=await page.locator('.release-work-grid').evaluate(grid=>{
   const a=grid.querySelector('.work-art').getBoundingClientRect(),b=grid.querySelector('li:last-child .work-art').getBoundingClientRect(),g=grid.getBoundingClientRect()
   return {widthDelta:Math.abs(a.width-b.width),heightDelta:Math.abs(a.height-b.height),centerDelta:Math.abs((b.left+b.right-g.left-g.right)/2)}
 })
 for(const delta of Object.values(report.centering))assert.ok(delta<1)
 await image(page,'centered-project')
 await page.getByRole('button',{name:'Engineering Lab'}).click()
 assert.equal(await page.locator('.work-project').count(),4)
 const yalla=page.locator('[data-work-id="project.YallaCar"]')
 await yalla.scrollIntoViewIfNeeded()
 await page.waitForTimeout(320)
 const galleryY=await page.evaluate(()=>scrollY)
 await yalla.click()
 await page.locator('dialog[open] h1').waitFor()
 await page.waitForTimeout(1450)
 const readerLayout=()=>page.locator('dialog[open]').evaluate(dialog=>{
   const rect=query=>dialog.querySelector(query).getBoundingClientRect()
   const header=rect('header'),title=rect('h1'),summary=rect('.ex-intro'),art=dialog.querySelector('.hero-image')
   const frame=art?.getBoundingClientRect()
   return {titleClearance:title.top-header.bottom,contentClearance:(frame||summary).top-header.bottom,overflow:dialog.scrollWidth-dialog.clientWidth,
     serif:getComputedStyle(dialog.querySelector('h1')).fontFamily.includes('Georgia')}
 })
 report.reader=await readerLayout()
 assert.ok(report.reader.titleClearance>=24&&report.reader.contentClearance>=24&&report.reader.serif&&report.reader.overflow<=1)
 await image(page,'project-exhibition')
 assert.equal(await page.locator('.plate-viewer[open]').count(),0)
 assert.equal(await page.locator('.hero-image figcaption').textContent(),'Promotional artwork')
 await page.locator('.plate-image').click()
 await page.locator('.plate-viewer img').evaluate(img=>img.decode())
 assert.match(await page.locator('.plate-viewer img').getAttribute('src'),/\/portfolio\/media\//)
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('.plate-image').evaluate(e=>e===document.activeElement),true)
 await page.locator('.folio-adjacent a').last().click()
 await page.locator('#ex-title').filter({hasText:'Taqweem'}).waitFor()
 await page.locator('.folio-adjacent a').first().click()
 await page.locator('#ex-title').filter({hasText:'Yalla Car'}).waitFor()
 await page.getByRole('button',{name:'Return to Selected Work'}).click()
 await page.waitForFunction(()=>document.activeElement?.dataset.workId==='project.YallaCar')
 assert.equal(await page.evaluate(()=>scrollY),galleryY)
 assert.equal(await page.getByRole('button',{name:'Engineering Lab'}).getAttribute('aria-pressed'),'true')
 await page.mouse.move(480,550)
 for(let i=0;i<4;i++){await page.mouse.wheel(0,-450);await page.waitForTimeout(160)}
 await page.evaluate(()=>window.scrollTo(0,0))
 await page.waitForFunction(()=>scrollY===0)
 assert.ok(await tower.evaluate(el=>el===document.querySelector('.viewport canvas')))
 const returned=await pose()
 report.poseDelta=Math.max(...browsingPose.map((value,index)=>Math.abs(value-returned[index])))
 assert.ok(report.poseDelta<.0001,JSON.stringify({browsingPose,returned,delta:report.poseDelta}))
 await page.waitForTimeout(500)
 await cdp.send('Page.stopScreencast')
 report.video=await encode(frames,out+'/scroll-journey.webm')
 await writeFile(out+'/desktop.json',JSON.stringify(report,null,2))
 await page.getByRole('link',{name:'View My Work'}).click()
 await page.waitForFunction(()=>Number(document.querySelector('.gallery-gl')?.dataset.drawn)>0)
 const fallback=await page.evaluate(()=>{
   const canvas=document.querySelector('.gallery-gl')
   canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
   return true
 })
 assert.ok(fallback)
 await page.waitForFunction(()=>document.querySelector('.gallery-gl')?.hidden)
 assert.equal(await page.locator('.release-work img[data-gl]').count(),0)
 assert.equal(await page.getByRole('alert').count(),0)
 report.contextLossFallback=true
 assert.deepEqual(errors,[])
 await context.close()

 for(const [device,width,height] of [['tablet',820,1180],['mobile',390,844]]){
   const mobile=device==='mobile'
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
   const p=await ctx.newPage()
   await p.goto(base)
   const shortcut=p.getByRole('link',{name:'View My Work'})
   if(mobile)await shortcut.tap();else{await shortcut.focus();await p.keyboard.press('Enter')}
   await p.locator('.release-work-heading').waitFor()
   await p.waitForFunction(()=>Math.abs(document.querySelector('#work').getBoundingClientRect().top)<3)
   await p.evaluate(()=>document.fonts.ready)
   await p.locator('.release-work .work-art img').first().evaluate(img=>img.decode())
   assert.equal(await p.locator('.work-project').count(),7)
   assert.equal(await p.locator('.gallery-gl').count(),0)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   const columns=await p.locator('.release-work-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)
   assert.equal(columns,mobile?1:2)
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
   const axe=await p.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(x=>({id:x.id,targets:x.nodes.map(n=>n.target)})))
   assert.deepEqual(axe,[])
   await image(p,device+'-gallery')
   report[device]={columns,axe}
   for(const id of covers){
     await p.goto(base+'/exhibitions/project.'+id)
     await p.locator('dialog[open] h1').waitFor()
     assert.equal(await p.locator('.hero-image img').count(),1)
     assert.equal(await p.locator('canvas').count(),0)
     const reader=await p.locator('dialog[open]').evaluate(dialog=>{
       const header=dialog.querySelector('header').getBoundingClientRect(),image=dialog.querySelector('.hero-image').getBoundingClientRect()
       return {clearance:image.top-header.bottom,overflow:dialog.scrollWidth-dialog.clientWidth}
     })
     assert.ok(reader.clearance>=24&&reader.overflow<=1,JSON.stringify({id,reader}))
     if(id==='YallaCar')await image(p,device+'-project')
   }
   await p.goto(base+'/classic/')
   await p.locator('.ed-cover').waitFor()
   assert.equal(await p.getByRole('link',{name:'Download CV'}).getAttribute('href'),'/portfolio/Naser-Bader-CV.pdf')
   assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>/\.glb|Landing-|simulation-/.test(r.name))),false)
   report[device].directProjects=covers.length
   await ctx.close()
 }
 const video=await browser.newPage()
 await video.goto(pathToFileURL(resolve(out,'scroll-journey.webm')).href)
 const played=await video.locator('video').evaluate(async v=>{
   v.muted=true;v.playbackRate=4
   const end=new Promise((ok,bad)=>{v.onended=ok;v.onerror=bad})
   await v.play();await end
   return {seconds:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames}
 })
 assert.ok(played.frames>80)
 report.video.playback=played
 report.build=(await readFile('dist/index.html','utf8')).match(/assets\/index-[\w-]+\.js/)?.[0]
 await writeFile(out+'/browser.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
