import {useEffect,useRef} from 'react'
import {useThree} from '@react-three/fiber'
import {Box3,Color,Raycaster,Vector2} from 'three'

// Hit the authored facade first, then test the shorter ray against intervening
// architecture and district meshes. Bounds only reject impossible intersections.
export default function EntrancePick({models,contract,onEnter,onHover,onFloor,onDiscover,selected,levels}){
  const {camera,gl,invalidate}=useThree()
  const painter=useRef(null),selection=useRef(selected)
  useEffect(()=>{selection.current=selected;painter.current?.()},[selected])
  useEffect(()=>{
    const canvas=gl.domElement,ray=new Raycaster(),ndc=new Vector2()
    const targets=new Map(),blockers=[],finishes=[]
    const shell=models[0].scene
    function register(root,id,color){
      root?.traverseVisible(n=>{
        if(!n.isMesh)return
        targets.set(n,id)
        const original=n.material
        if(!original?.emissive)return
        const lit=original.clone()
        if(original.transparent){
          const prior=original.onBeforeCompile
          lit.onBeforeCompile=function(shader,r){
            prior.call(this,shader,r)
            shader.uniforms.facadeAccent={value:new Color(color)}
            shader.fragmentShader='uniform vec3 facadeAccent;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
              'outgoingLight+=facadeAccent*.052/max(.04,diffuseColor.a);\n#include <opaque_fragment>')
          }
          lit.customProgramCacheKey=()=>original.customProgramCacheKey()+'-selected-floor'
        }else{lit.emissive.set(color);lit.emissiveIntensity=.35}
        finishes.push({id,n,original,lit})
      })
    }
    for(const d of contract.entry_doors)register(shell.getObjectByName(d.node),'entrance','#eab977')
    for(const floor of levels){
      if(shell.getObjectByName('Select_'+floor.id))register(shell.getObjectByName('Exterior_Glass_'+floor.id),floor.id,floor.accent)
    }
    const meshes=[...targets.keys()]
    for(const m of models)m.scene.traverseVisible(n=>{
      if(!n.isMesh||targets.has(n))return
      const g=n.isInstancedMesh?n:n.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      blockers.push([n,new Box3().copy(g.boundingBox).applyMatrix4(n.matrixWorld)])
    })
    let over=null,press=null,frame=0
    const pointers=new Set()
    function paint(){
      const active=over||selection.current
      for(const f of finishes)f.n.material=f.id===active?f.lit:f.original
      invalidate()
    }
    painter.current=paint;paint()
    function hover(id){
      if(over===id)return
      over=id;canvas.style.cursor=id?'pointer':''
      onHover(id==='entrance');onDiscover(id&&id!=='entrance'?id:null);paint()
    }
    function pick(e){
      const r=canvas.getBoundingClientRect()
      ndc.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2)
      ray.setFromCamera(ndc,camera);ray.far=Infinity
      const hit=ray.intersectObjects(meshes,false)[0]
      if(!hit)return null
      ray.far=hit.distance-.012
      for(const [n,box] of blockers){
        if(ray.ray.intersectsBox(box)&&ray.intersectObject(n,false).length)return null
      }
      return targets.get(hit.object)
    }
    function down(e){cancelAnimationFrame(frame);pointers.add(e.pointerId);press=pointers.size===1&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null}
    function move(e){
      if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press=null
      cancelAnimationFrame(frame)
      if(pointers.size||e.pointerType==='touch'){hover(null);return}
      frame=requestAnimationFrame(()=>hover(pick(e)))
    }
    function up(e){
      const intentional=press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<=5
      press=null;pointers.delete(e.pointerId)
      if(!intentional)return
      const id=pick(e)
      if(id==='entrance')onEnter()
      else if(id)onFloor(id)
    }
    function cancel(e){pointers.delete(e.pointerId);press=null;cancelAnimationFrame(frame);hover(null)}
    const viewport=canvas.closest('.viewport')
    const key=e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();onEnter()}}
    viewport.addEventListener('keydown',key)
    const handlers={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,wheel:cancel}
    for(const [type,fn] of Object.entries(handlers))canvas.addEventListener(type,fn)
    return ()=>{
      cancelAnimationFrame(frame);painter.current=null
      canvas.style.cursor='';onDiscover(null);onHover(false)
      for(const f of finishes){f.n.material=f.original;f.lit.dispose()}
      for(const [type,fn] of Object.entries(handlers))canvas.removeEventListener(type,fn)
      viewport.removeEventListener('keydown',key)
    }
  },[gl,camera,models,contract,levels,onEnter,onHover,onFloor,onDiscover,invalidate])
  return null
}
