import {Color,Vector3} from 'three'

// Approximate the local diffuse return missing from a single outdoor studio probe.
// The uniforms come from the approved floor reveal and cabin bounce fixtures.
export function interiorBounce(model,name,rig){
  const floor=/^floor_(\d\d)/.exec(name)?.[1]
  const light=rig.lights.find(l=>l.name===(floor?'V21 | F'+floor+' reflected reveal':'V21 | cabin panel bounce'))
  if((!floor && name!=='elevator.glb') || !light)return
  const energy=name==='elevator.glb'?.20:floor==='01'?.42:.64
  const tint=new Color(...light.color_linear).multiplyScalar(energy)
  model.scene.traverse(n=>{
    const m=n.material
    if(!m?.isMeshStandardMaterial || m.transparent || m.emissiveMap || m.userData.localBounce)return
    m.userData.localBounce=true
    const original=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-local-bounce'
    m.onBeforeCompile=function(shader,renderer){
      original.call(this,shader,renderer)
      shader.uniforms.towerBounce={value:tint}
      shader.uniforms.revealSource={value:new Vector3(...light.position)}
      shader.vertexShader='varying vec3 bounceWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 bouncePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          bouncePoint=instanceMatrix*bouncePoint;
        #endif
        bounceWorld=(modelMatrix*bouncePoint).xyz;`)
      shader.fragmentShader='uniform vec3 towerBounce; uniform vec3 revealSource; varying vec3 bounceWorld;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += material.diffuseColor * towerBounce * (.28+2.8/(1.+.045*dot(bounceWorld-revealSource,bounceWorld-revealSource)));')
    }
  })
}

