import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
const require=createRequire(import.meta.url)
const {chromium}=require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage(),report=[]
 for(const name of ['scroll-journey.webm','final/complete-experience.webm','final/panoramic-journey.webm']){
   await p.goto(pathToFileURL(resolve('qa/release',name)).href)
   const observed=await p.locator('video').evaluate(async v=>{
     v.muted=true;v.playbackRate=4
     const end=new Promise((resolve,reject)=>{v.onended=resolve;v.onerror=reject})
     await v.play();await end
     return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,frames:v.getVideoPlaybackQuality().totalVideoFrames}
   })
   assert.ok(observed.frames>50&&observed.width>1000)
   report.push({name,...observed})
 }
 await writeFile('qa/release/playback.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
