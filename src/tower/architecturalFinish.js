import {CompressedCubeTexture,CubeTexture,DataTexture,HalfFloatType,LinearMipmapLinearFilter,LinearSRGBColorSpace,PMREMGenerator,RGBAFormat,Vector3} from 'three'
import {appUrl} from '../paths'

export function gradeArchitecture(model){
  const materials=new Set()
  model.scene.traverse(n=>{if(n.material?.isMeshStandardMaterial)materials.add(n.material)})
  for(const m of materials){
    if(m.userData.presentationGraded)continue
    m.userData.presentationGraded=true
    if(/Calacatta|Quarter Sawn Walnut|Marine teak/i.test(m.name)&&m.map){
      // Vary the grain across the original boards and slabs without rotating normals or breaking UV seams.
      const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
      m.customProgramCacheKey=()=>key+'-grain'
      m.onBeforeCompile=function(shader,renderer){
        prior.call(this,shader,renderer)
        shader.vertexShader='varying vec3 grainPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',"#include <project_vertex>\nvec4 grainPoint=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ngrainPoint=instanceMatrix*grainPoint;\n#endif\ngrainPosition=(modelMatrix*grainPoint).xyz;")
        shader.fragmentShader='varying vec3 grainPosition;\n'+shader.fragmentShader.replace('#include <map_fragment>',"#include <map_fragment>\nfloat grain=.5+.5*sin(dot(grainPosition,vec3(.83,.53,.37))+sin(grainPosition.z*.81));\n#ifdef USE_MAP\nvec3 displaced=texture2D(map,vMapUv+vec2(.39,.17)).rgb;\ndiffuseColor.rgb=diffuse*mix(sampledDiffuseColor.rgb,displaced,smoothstep(.33,.68,grain));\n#endif\ndiffuseColor.rgb*=mix(vec3(.81,.84,.87),vec3(1.03,1.02,1.),grain);")
      }
    }
    if(m.name==='P02 Bead blasted aluminium'){m.color.multiplyScalar(.69);m.roughness=.39}
    if(/Anodised graphite|Ink resin|Mesh rubber|Blackened Hardware/.test(m.name)){
      m.color.multiplyScalar(.63);m.roughness=Math.max(.38,m.roughness)
    }
    if(/District \| (Cool|Warm[12]|Dim)/.test(m.name)){
      const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
      m.customProgramCacheKey=()=>key+'-window-occupancy'
      m.onBeforeCompile=function(shader,renderer){
        prior.call(this,shader,renderer)
        shader.vertexShader='varying vec3 districtWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',"#include <project_vertex>\nvec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\ndistrictWorld=(modelMatrix*wp).xyz;")
        shader.fragmentShader='varying vec3 districtWorld;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',"#include <emissivemap_fragment>\nvec3 cell=floor((districtWorld+vec3(.2))/vec3(4.,3.3,4.));\nfloat occupied=fract(sin(dot(cell,vec3(12.99,78.23,37.72)))*4375.54);\ntotalEmissiveRadiance*=mix(vec3(.24,.28,.32),vec3(1.53,1.24,.96),smoothstep(.17,.77,occupied));")
      }
    }
    if(/^F0[1-6]_Light$/.test(m.name))m.emissiveIntensity*=1.65
    if(/^Portfolio \|/i.test(m.name)&&m.emissiveMap)m.emissiveIntensity=.85
    else if(/^screen_/i.test(m.name)&&m.emissiveMap)m.emissiveIntensity*=1.3
    if(/Champagne Brushed|P02 Brass|^Gold$/.test(m.name)){
      m.color.multiplyScalar(1.16)
      m.roughness=Math.max(.24,m.roughness*.79)
    }
    if(/Warm Diffuser|Brand Backplate/.test(m.name))m.emissiveIntensity*=1.42
  }
}

// A single on-site capture lets the polished plaza see the actual silhouette,
// glazed floors and district. The probe is reused as the visitor orbits.
export async function plazaReflection(gl,scene){
  if(import.meta.env.DEV && new URLSearchParams(location.search).has('captureProbe')){
    const generator=new PMREMGenerator(gl)
    let captured,cube
    try{
      captured=generator.fromScene(scene,0,.18,220,{position:new Vector3(10.5,.24,5.1),size:256})
      const size=captured.width
      const faces=[1,0,2,3,4,5].map(face=>{
        const raw=new Uint16Array(size*size*4),oriented=new Uint16Array(raw.length)
        gl.readRenderTargetPixels(captured,0,0,size,size,raw,face)
        for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(let c=0;c<4;c++){
          const index=(y*size+x)*4+c
          let value=raw[index]
          // Repair non-finite source samples before convolution spreads them
          // throughout the higher roughness levels. Copy local finite radiance.
          if((value&0x7c00)===0x7c00){
            let neighbour=index
            while(neighbour>=0 && (raw[neighbour]&0x7c00)===0x7c00)neighbour-=4
            value=neighbour>=0?raw[neighbour]:0
          }
          oriented[(y*size+size-1-x)*4+c]=value
        }
        return new DataTexture(oriented,size,size,RGBAFormat,HalfFloatType)
      })
      cube=new CubeTexture(faces)
      cube.type=HalfFloatType;cube.colorSpace=LinearSRGBColorSpace
      cube.generateMipmaps=true;cube.minFilter=LinearMipmapLinearFilter;cube.needsUpdate=true
      return generator.fromCubemap(cube)
    }
    finally{captured?.dispose();cube?.dispose();generator.dispose()}
  }
  const response=await fetch(appUrl('/identity/plaza-reflection.rgba16f.gz'))
  if(!response.ok)throw Error('The plaza reflection could not load.')
  // Some static hosts apply Content-Encoding to .gz files. Fetch has already
  // decoded those responses; hosts serving the file as binary need one pass.
  const bytes=new Uint8Array(await response.arrayBuffer())
  const buffer=bytes[0]===0x1f && bytes[1]===0x8b
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : bytes.buffer
  const faces=Array.from({length:6},()=>({width:256,height:256,mipmaps:[]}))
  let offset=0
  for(let size=256;size>=8;size/=2){
    for(const face of faces){
      const data=new Uint16Array(buffer,offset,size*size*4)
      face.mipmaps.push({width:size,height:size,data})
      offset+=data.byteLength
    }
  }
  if(offset!==buffer.byteLength)throw Error('Invalid reflection mip chain.')
  const texture=new CompressedCubeTexture(faces,RGBAFormat,HalfFloatType)
  texture.name='Plaza architecture'
  texture.colorSpace=LinearSRGBColorSpace
  texture.isPMREMTexture=true
  texture.minFilter=LinearMipmapLinearFilter
  texture.needsUpdate=true
  return {texture,dispose:()=>texture.dispose()}
}

export function reflectPlaza(probe,models){
  const surfaces=new Set()
  for(const model of models)model.scene.traverse(n=>{if(n.material)surfaces.add(n.material)})
  for(const m of surfaces){
    if(!/Flamed Plaza Granite|District \| Asphalt/.test(m.name))continue
    m.envMap=probe.texture
    m.envMapIntensity=m.name.includes('Asphalt')?.62:1.34
    m.roughness=m.name.includes('Asphalt')?.41:.25
    if(m.isMeshPhysicalMaterial){m.clearcoat=.48;m.clearcoatRoughness=.21}
    m.needsUpdate=true
  }
}
