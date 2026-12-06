import {DataTexture,HalfFloatType,DataUtils,LinearFilter,RGBAFormat} from 'three'

const width=56,height=48,levels=[0,5,9,13,17,21]

// Sample the release's finite architectural pools once. Each floor gets two
// irradiance slices, so a ceiling and the slab above it can have different light.
export function buildIrradiance(rig){
  const data=new Uint16Array(width*height*12*4)
  levels.forEach((base,index)=>{
    const id='F0'+(index+1)
    const fixtures=rig.lights.filter(l=>l.name.startsWith(id+'_Pool')||l.name.startsWith(id+'_Grazing')||
      (index===0&&/Lobby Soft Recessed Pool|Golden Grounded Entry|entry bronze reveal/.test(l.name))||
      (index===5&&/Pergola lounge wash/.test(l.name)))
    for(let layer=0;layer<2;layer++)for(let z=0;z<height;z++)for(let x=0;x<width;x++){
      const worldX=-3+24*(x+.5)/width,worldZ=-15+22*(z+.5)/height
      const y=base+(layer?3.1:.35),rgb=[0,0,0]
      for(const f of fixtures){
        const dx=worldX-f.position[0],dy=y-f.position[1],dz=worldZ-f.position[2]
        const d2=dx*dx+dy*dy+dz*dz
        const facing=Math.max(0,(dx*f.direction[0]+dy*f.direction[1]+dz*f.direction[2])/Math.sqrt(d2+.01))
        const power=f.energy_blender*(.008+.66*facing**5)/(3+d2)*.063
        for(let c=0;c<3;c++)rgb[c]+=power*f.color_linear[c]**1.65
      }
      const offset=4*((index*2+layer)*width*height+z*width+x)
      rgb.forEach((v,c)=>{data[offset+c]=DataUtils.toHalfFloat(Math.min(2.5,v))})
      data[offset+3]=DataUtils.toHalfFloat(1)
    }
  })
  const texture=new DataTexture(data,width,height*12,RGBAFormat,HalfFloatType)
  texture.minFilter=texture.magFilter=LinearFilter;texture.needsUpdate=true
  return texture
}

export function applyIrradiance(model,texture,groundOnly=false){
  model.scene.traverse(n=>{
    const m=n.material
    if(!m?.isMeshStandardMaterial||m.transparent||m.userData.poolIrradiance||
      (groundOnly&&!/Flamed Plaza Granite|District \| Asphalt|Bluestone/.test(m.name)))return
    m.userData.poolIrradiance=true
    const original=m.onBeforeCompile,key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-tower-pools'
    m.onBeforeCompile=function(s,r){
      original.call(this,s,r)
      s.uniforms.poolIrradiance={value:texture}
      s.vertexShader='varying vec3 poolWorld;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 poolPos=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        poolPos=instanceMatrix*poolPos;
        #endif
        poolWorld=(modelMatrix*poolPos).xyz;`)
      s.fragmentShader='varying vec3 poolWorld; uniform sampler2D poolIrradiance;\n'+s.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec2 st=(poolWorld.xz+vec2(3.,15.))/vec2(24.,22.);
        if(all(greaterThanEqual(st,vec2(0.)))&&all(lessThanEqual(st,vec2(1.)))){
          float id=clamp(floor((poolWorld.y-.94)/4.),0.,5.);
          float base=id<.5?0.:1.+4.*id;
          float row=(2.*id+clamp(st.y,.011,.989))/12.;
          vec3 low=texture2D(poolIrradiance,vec2(st.x,row)).rgb;
          vec3 high=texture2D(poolIrradiance,vec2(st.x,row+1./12.)).rgb;
          float interior=smoothstep(3.65,5.,poolWorld.x)*(1.-smoothstep(17.45,18.,poolWorld.x))*smoothstep(.05,.8,-poolWorld.z);
          float spill=mix(interior,1.,1.-smoothstep(.08,.4,poolWorld.y));
          reflectedLight.indirectDiffuse+=material.diffuseColor*mix(low,high,clamp((poolWorld.y-base-.35)/2.75,0.,1.))*spill*.82;
        }`)
    }
    m.needsUpdate=true
  })
}
