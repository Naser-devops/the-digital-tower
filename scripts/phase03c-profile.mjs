// Executed in an isolated Chrome QA page. Freeze the camera for all pass comparisons.
export async function profileScene(){
  const r=window.qaRenderer,s=window.qaScene,c=window.qaCamera,g=r.getContext()
  const ext=g.getExtension('EXT_disjoint_timer_query_webgl2')
  const gpu=g.getExtension('WEBGL_debug_renderer_info')
  const results={renderer:g.getParameter(gpu.UNMASKED_RENDERER_WEBGL),position:c.position.toArray(),rotation:c.quaternion.toArray(),resolution:[g.drawingBufferWidth,g.drawingBufferHeight],programs:r.info.programs.length,textures:r.info.memory.textures,groups:[],passes:{}}
  const transparent=[],textures=new Set()
  s.traverseVisible(n=>{
    if(n.material?.transparent)transparent.push(n)
    for(const value of Object.values(n.material||{}))if(value?.isTexture)textures.add(value)
  })
  results.estimatedMaterialTextureBytes=[...textures].reduce((n,t)=>n+(t.image?.width||0)*(t.image?.height||0)*4*(t.generateMipmaps?4/3:1),0)
  results.groups=s.children.filter(n=>n.isGroup).map(n=>({name:n.name,children:n.children.length,visible:n.visible}))
  const frame=()=>new Promise(requestAnimationFrame)
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
  async function measure(label){
    const cpu=[],gpu=[],wall=[]
    for(let i=0;i<11;i++){
      await frame()
      const q=ext&&g.createQuery()
      if(q)g.beginQuery(ext.TIME_ELAPSED_EXT,q)
      const start=performance.now()
      r.render(s,c)
      cpu.push(performance.now()-start)
      if(q)g.endQuery(ext.TIME_ELAPSED_EXT)
      // Synchronous readback forces command completion. Report separately from submission time.
      g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))
      wall.push(performance.now()-start)
      if(q){
        while(!g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE))await frame()
        if(!g.getParameter(ext.GPU_DISJOINT_EXT))gpu.push(g.getQueryParameter(q,g.QUERY_RESULT)/1e6)
        g.deleteQuery(q)
      }
    }
    results.passes[label]={submitMs:median(cpu),completedMs:median(wall),gpuMs:gpu.length?median(gpu):null,calls:r.info.render.calls,triangles:r.info.render.triangles}
  }
  await measure('full')
  transparent.forEach(n=>n.visible=false);await measure('withoutTransparency');transparent.forEach(n=>n.visible=true)
  const district=s.children.filter(n=>n.isGroup&&n.visible).find(n=>n.getObjectByName('District')||n.children.some(k=>/District|City|Street|Plaza/i.test(k.name))&&n.children.length>100)
  if(district){district.visible=false;await measure('withoutDistrict');district.visible=true;results.district=district.name}
  r.shadowMap.autoUpdate=true;await measure('refreshShadow');r.shadowMap.autoUpdate=false
  r.render(s,c)
  return results
}

// Add one red byte per transparent fragment surviving the opaque depth buffer.
// Read back this diagnostic framebuffer before restoring the production scene.
export function transparentCoverage(){
  const r=window.qaRenderer,s=window.qaScene,c=window.qaCamera,g=r.getContext()
  const nodes=[],opaque=new Map(),variants=new Map()
  const bg=s.background,auto=r.autoClear,clear=r.getClearColor(s.fog.color.clone()),alpha=r.getClearAlpha()
  s.traverseVisible(n=>{
    if(!n.isMesh)return
    nodes.push([n,n.material])
    if(n.material.transparent)return
    if(!opaque.has(n.material))opaque.set(n.material,n.material.colorWrite)
  })
  try{
    s.background=null;r.autoClear=false;r.setClearColor(0x000000,0);r.clear()
    for(const [m] of opaque)m.colorWrite=false
    for(const [n,m] of nodes)if(m.transparent)n.visible=false
    r.render(s,c)
    for(const [n,m] of nodes){
      n.visible=m.transparent
      if(!m.transparent)continue
      if(!variants.has(m)){
        const variant=m.clone()
        variant.blending=2;variant.depthWrite=false;variant.forceSinglePass=m.forceSinglePass
        variant.onBeforeCompile=shader=>{
          const k=shader.fragmentShader.lastIndexOf('}')
          shader.fragmentShader=shader.fragmentShader.slice(0,k)+'gl_FragColor=vec4(1./255.,0.,0.,1.);\n}'
        }
        variants.set(m,variant)
      }
      n.material=variants.get(m)
    }
    r.render(s,c)
    const pixels=new Uint8Array(g.drawingBufferWidth*g.drawingBufferHeight*4)
    g.readPixels(0,0,g.drawingBufferWidth,g.drawingBufferHeight,g.RGBA,g.UNSIGNED_BYTE,pixels)
    let touched=0,fragments=0,maximum=0
    for(let i=0;i<pixels.length;i+=4){const hits=pixels[i];if(hits)touched++;fragments+=hits;maximum=Math.max(hits,maximum)}
    return {pixels:pixels.length/4,touched,fragments,maximum,meanOnCovered:touched?fragments/touched:0}
  }finally{
    for(const [n,m] of nodes){n.visible=true;n.material=m}
    for(const [m,write] of opaque)m.colorWrite=write
    for(const m of variants.values())m.dispose()
    s.background=bg;r.autoClear=auto;r.setClearColor(clear,alpha);r.render(s,c)
  }
}
