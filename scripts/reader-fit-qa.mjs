import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
const require=createRequire(import.meta.url)
const {chromium}=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
const baseline=process.argv.includes('--baseline')
const source=process.argv.includes('--production')?'production':'dev'
const base=source==='production'?'http://127.0.0.1:4305':'http://localhost:4306'
const folder='qa/reader-fit'
await mkdir(folder,{recursive:true})
const browser=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']})
const results=[],errors=[]
const ids=['StackHouse','Aurelis','Velora','Taqweem','StudentHub','YallaCar','GymReserve']
try{
 for(const [width,height,dpr] of (baseline?[[1280,665,1.5]]:[[1280,665,1.5],[1920,997,1],[820,1180,1],[710,800,1],[390,844,2]])){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,reducedMotion:width===1280?'no-preference':'reduce'})
  page.on('pageerror',e=>errors.push(e.message))
  for(const id of (baseline?['StackHouse']:ids)){
   const fromGallery=width===1280&&id==='StackHouse'
   let y,link,sourceArt
   if(fromGallery){
    await page.goto(base+'/')
    link=page.locator('a[data-work-id="project.StackHouse"]')
    await page.getByRole('link',{name:'View My Work'}).click()
    await link.scrollIntoViewIfNeeded()
    await page.waitForTimeout(900)
    await link.focus()
    sourceArt=await link.locator('.work-art').boundingBox()
    y=await page.evaluate(()=>scrollY)
    await link.press('Enter')
    if(!baseline){
     const transfer=page.locator('.work-veil img')
     await transfer.waitFor()
     assert.equal(await transfer.evaluate(img=>getComputedStyle(img).objectFit),'cover')
    }
   }else await page.goto(base+'/exhibitions/project.'+id)
   const dialog=page.locator('dialog.reader-host[open]')
   await dialog.locator('h1').waitFor()
   await dialog.locator('.folio-art img').evaluate(el=>el.decode())
   await page.evaluate(()=>document.fonts.ready)
   if(fromGallery)await page.waitForTimeout(1100)
   const state=await dialog.evaluate(d=>{
    const root=document.documentElement,rect=s=>d.querySelector(s).getBoundingClientRect()
    const h=rect('header'),hero=rect('.folio-cover'),a=rect('.folio-art'),copy=rect('.folio-cover-copy'),next=d.querySelector('.folio-evidence,.folio-ledger').getBoundingClientRect()
    const img=d.querySelector('.folio-art img')
    return {outerGutter:innerWidth-root.clientWidth,readerGutter:d.offsetWidth-d.clientWidth,headerLeft:h.left,headerRight:innerWidth-h.right,artTop:a.top,headerHeight:h.height,heroPad:Math.min(a.top,copy.top)-h.bottom,sectionGap:next.top-Math.max(a.bottom,copy.bottom),wraps:d.scrollWidth-d.clientWidth,imgRatio:img.naturalWidth/img.naturalHeight,frameRatio:a.width/a.height,copyRight:copy.right,artLeft:a.left,stacked:a.top>=copy.bottom-1,heroWidth:hero.width}
   })
   results.push({width,height,project:id,...state})
   if(!baseline){
    assert.ok(state.outerGutter===0&&state.readerGutter===0&&state.wraps===0,JSON.stringify(state))
    assert.ok(state.headerLeft<1&&state.headerRight<1&&state.heroPad>=15&&state.heroPad<=38,JSON.stringify(state))
    assert.ok(Math.abs(state.imgRatio-state.frameRatio)<.02,JSON.stringify(state))
    assert.ok(width<=720?state.stacked:state.copyRight<state.artLeft,JSON.stringify(state))
   }
   if(id==='StackHouse'){
    await page.screenshot({path:folder+'/'+(baseline?'before':'after')+'-'+source+'-'+width+'.jpg',type:'jpeg',quality:87})
    const current=await page.evaluate(()=>scrollY)
    await page.keyboard.press('PageDown')
    await page.waitForFunction(()=>document.querySelector('.reader-host').scrollTop>60)
    await page.mouse.move(width/2,height*.65)
    const scrolled=await dialog.evaluate(d=>d.scrollTop)
    await page.mouse.wheel(0,360)
    await page.waitForFunction(n=>document.querySelector('.reader-host').scrollTop>n+30,scrolled)
    assert.equal(await page.evaluate(()=>scrollY),current)
    if(fromGallery){
     await page.keyboard.press('Escape')
     await page.waitForFunction(()=>!document.querySelector('dialog[open]'))
     assert.equal(await page.evaluate(()=>scrollY),y)
     assert.equal(await link.evaluate(a=>a===document.activeElement),true)
     if(!baseline){
      const restored=await link.locator('.work-art').boundingBox()
      assert.ok(['x','y','width','height'].every(key=>Math.abs(restored[key]-sourceArt[key])<=1),JSON.stringify({sourceArt,restored}))
     }
    }
   }
  }
  await page.close()
 }
 assert.deepEqual(errors,[])
}finally{
 await writeFile(folder+'/'+(baseline?'before':'after')+'-'+source+'.json',JSON.stringify({results,errors},null,2))
 await browser.close()
}
