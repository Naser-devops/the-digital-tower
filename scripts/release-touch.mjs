import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
const require=createRequire(import.meta.url)
const {chromium}=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
const out=process.env.TOWER_QA_DIR||'qa/release'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2})
 const cdp=await p.context().newCDPSession(p)
 await p.goto('http://127.0.0.1:4305/')
 await p.locator('.viewport canvas').waitFor()
 await p.getByRole('button',{name:'Enter the Tower'}).waitFor({timeout:120000})
 async function swipe(x,y,toX,toY){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
   for(let i=1;i<=9;i++){
     const t=i/9
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(toX-x)*t,y:y+(toY-y)*t}]})
     await p.waitForTimeout(27)
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 }
 await swipe(245,500,245,125)
 await p.waitForFunction(()=>scrollY>220)
 await swipe(260,630,260,190)
 await p.waitForFunction(()=>scrollY>=700)
 await p.waitForFunction(()=>Number(document.querySelector('.gallery-gl')?.dataset.drawn)>0)
 const evidence=await p.evaluate(()=>{
   const canvas=document.querySelector('.gallery-gl')
   const owners=[...document.querySelectorAll('.release-work img[data-gl]')]
   return {top:scrollY,devicePixelRatio,draws:+canvas.dataset.drawn,owners:owners.length,
     underlyingDomVisible:owners.filter(im=>getComputedStyle(im).opacity!=='0').length,
     canvas:[canvas.clientWidth,canvas.clientHeight],viewport:[document.documentElement.clientWidth,innerHeight]}
 })
 assert.equal(evidence.draws,evidence.owners)
 assert.equal(evidence.underlyingDomVisible,0)
 assert.deepEqual(evidence.canvas,evidence.viewport)
 await p.screenshot({path:out+'/mobile-webgl.jpg',type:'jpeg',quality:88})
 await p.locator('.work-project').first().tap()
 await p.locator('dialog[open] h1').waitFor()
 await p.getByRole('button',{name:'Return to Selected Work'}).tap()
 await p.waitForFunction(()=>document.activeElement?.dataset.workId==='project.Aurelis')
 await writeFile(out+'/mobile-webgl.json',JSON.stringify(evidence,null,2))
}finally{await browser.close()}
