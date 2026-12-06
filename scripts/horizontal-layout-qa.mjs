import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
const req=createRequire(import.meta.url)
const {chromium}=req(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars'],args:['--force-high-performance-gpu']})
const fix=process.argv.includes('--verify')
const base=process.argv.includes('--preview')?'http://127.0.0.1:4305':'http://localhost:4306'
const out='qa/horizontal-layout'
await mkdir(out,{recursive:true})
const results=[]
try {
 for(const [width,height,dpr] of [[1280,665,1.5],[1920,997,1],[390,844,2]]){
  const page=await b.newPage({viewport:{width,height},deviceScaleFactor:dpr})
  await page.goto(base)
  await page.locator('.hero-copy').waitFor()
  const inspect=async(label)=>{
    const measurement=await page.evaluate(()=>{
      const d=document.documentElement
      const position=(s)=>{const r=document.querySelector(s)?.getBoundingClientRect();return r&&[r.left,r.right]}
      const over=[...document.querySelectorAll('body *')].map(e=>[e.tagName+'.'+e.className,e.getBoundingClientRect().right+scrollX]).filter(([,right])=>right>d.clientWidth+1).slice(0,10)
      return {client:d.clientWidth,extent:d.scrollWidth,x:scrollX,hero:position('.experience'),logo:position('.identity'),over}
    })
    results.push({width,height,dpr,label,...measurement})
    if(fix&&(measurement.extent!==measurement.client||measurement.x!==0||Math.abs(measurement.hero[0])>1||Math.abs(measurement.hero[1]-measurement.client)>1||measurement.logo[0]<16))throw Error(JSON.stringify(results.at(-1)))
  }
  await inspect('mount')
  await page.getByRole('button',{name:'Enter the Tower'}).waitFor({timeout:120000})
  await page.waitForTimeout(600)
  await inspect('ready')
  await page.evaluate(()=>scrollTo(400,0))
  await page.waitForTimeout(200)
  await inspect('horizontal attempt')
  if(width!==390)await page.screenshot({path:out+'/'+(fix?'after':'before')+'-'+width+'.jpg',type:'jpeg',quality:82})
  await page.evaluate(()=>scrollTo(0,innerHeight+210))
  await page.waitForTimeout(1200)
  await inspect('gallery')
  if(width===1280){
   await page.waitForFunction(()=>Number(document.querySelector('.gallery-gl')?.dataset.drawn)>0)
   await page.evaluate(()=>window.addEventListener('resize',()=>{
    const d=document.documentElement,canvas=document.querySelector('.gallery-gl')
    window.qaResize={client:d.clientWidth,extent:d.scrollWidth,canvasRight:canvas?.getBoundingClientRect().right}
    window.scrollBy(400,0)
    window.qaResize.x=scrollX
   },{once:true}))
   await page.setViewportSize({width:1120,height})
   await page.waitForFunction(()=>window.qaResize)
   const resized=await page.evaluate(()=>window.qaResize)
   results.push({width,height,dpr,label:'resizing live gallery',...resized})
   if(fix&&(resized.extent!==resized.client||resized.x!==0))throw Error(JSON.stringify(resized))
   await page.waitForTimeout(500)
   await inspect('resized gallery')
   await page.setViewportSize({width,height})
   await page.waitForTimeout(500)
  }
  await page.mouse.move(width-18,320)
  await page.waitForTimeout(200)
  await inspect('right pointer')
  await page.evaluate(()=>scrollTo(400,0))
  await page.waitForTimeout(450)
  await inspect('return')
  await page.close()
 }
}finally{
 await writeFile(out+'/'+(fix?'verified':'baseline')+(base.includes('4305')?'-production':'-dev')+'.json',JSON.stringify(results,null,2))
 console.log(JSON.stringify(results.filter(x=>x.extent>x.client||x.x).slice(0,4)),results.length+' samples')
 await b.close()
}
