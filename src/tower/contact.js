import {DataTexture,LinearFilter,RGBAFormat} from 'three'
import {appUrl} from '../paths'

let ready
export function contactAtlas(){
  return ready??=fetch(appUrl('/identity/fitout-light.rgba')).then(async r=>{
    if(!r.ok)throw Error('Floor contact data could not load')
    const data=new Uint8Array(await r.arrayBuffer())
    if(data.length!==192*192*6*4)throw Error('Invalid floor contact data')
    const texture=new DataTexture(data,192,1152,RGBAFormat)
    texture.minFilter=texture.magFilter=LinearFilter
    texture.needsUpdate=true
    return texture
  })
}
export function applyContact(model,texture){
  // Static batching retains each slab's source node. Batches sharing its material
  // sample the atlas only at the six floor elevations, inside the building.
  const surfaces=new Set()
  model.scene.traverse(n=>{
    if(/^F0[1-6]_FloorSlab$/.test(n.userData.name||n.name))n.traverse(p=>{if(p.isMesh)surfaces.add(p.material)})
  })
  for(const m of surfaces){
    if(m.userData.floorContact)continue
    m.userData.floorContact=true
    const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-baked-fitout-v1'
    m.onBeforeCompile=function(s,r){
      prior.call(this,s,r)
      s.uniforms.floorContact={value:texture}
      s.vertexShader='varying vec3 floorWorld;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 contactPos=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        contactPos=instanceMatrix*contactPos;
        #endif
        floorWorld=(modelMatrix*contactPos).xyz;`)
      s.fragmentShader='uniform sampler2D floorContact; varying vec3 floorWorld;\n'+s.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
        float floorId=clamp(floor((floorWorld.y+1.)/4.),0.,5.);
        float level=floorId==0.?0.:floorId*4.+1.;
        vec2 floorUV=vec2(floorWorld.x/18.,(floorWorld.z+14.)/14.);
        if(abs(floorWorld.y-level)<.12 && all(greaterThanEqual(floorUV,vec2(0.))) && all(lessThanEqual(floorUV,vec2(1.)))){
          vec4 baked=texture2D(floorContact,vec2(floorUV.x,(floorId+clamp(floorUV.y,.004,.996))/6.));
          reflectedLight.indirectDiffuse=(reflectedLight.indirectDiffuse+material.diffuseColor*baked.rgb)*baked.a;
          reflectedLight.directDiffuse*=mix(.72,1.,baked.a);
          reflectedLight.indirectSpecular*=baked.a;
        }`)
    }
    m.needsUpdate=true
  }
}

