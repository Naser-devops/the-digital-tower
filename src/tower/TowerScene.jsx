import {bindElevator} from '../elevator/binding'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EquirectangularReflectionMapping, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import { fixtures, presentationLights } from './lighting'
import { loadModel, loadCollisions, visualModels, readJSON, root } from './assets'
import { studioProbe } from './studioProbe'

import {warmVisible} from './warmVisible'
import Player from '../player/Player'
import EntrancePick from '../experience/EntrancePick'
import {buildIrradiance,applyIrradiance} from './irradiance'
import {gradeArchitecture,plazaReflection,reflectPlaza} from './architecturalFinish'
import Journey from '../experience/Journey'
import {contactAtlas,applyContact} from './contact'
import views from './views.json'

let lighting
function loadLighting() {
  return lighting ??= Promise.all([
    new TextureLoader().loadAsync(root+'textures/blue_hour.jpg').then(texture => {
      texture.colorSpace = SRGBColorSpace
      texture.mapping = EquirectangularReflectionMapping
      return texture
    }),
    readJSON('lighting_rig')
  ])
}
const presented = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))

function Camera({view}) {
  const {camera,size,invalidate} = useThree()
  const pose = views[view]
  const target = useMemo(() => new Vector3(...pose.position).addScaledVector(new Vector3(...pose.direction), view ? 1 : 47), [pose,view])
  useLayoutEffect(() => {
    camera.position.fromArray(pose.position)
    camera.lookAt(target)
    const aspect = size.width / size.height
    // Three.js owns mutable camera and renderer state outside React.
    // oxlint-disable-next-line react/immutability
    camera.fov = 2 * Math.atan(18 / pose.lens / (view ? Math.min(1.65,aspect) : Math.min(1,aspect))) * 180 / Math.PI
    camera.near = view ? 0.035 : 0.65
    camera.updateProjectionMatrix()
    invalidate()
  }, [pose,target,camera,size,view,invalidate])
  return view === 0 && <OrbitControls target={target} enablePan={false} minDistance={27} maxDistance={80} maxPolarAngle={Math.PI * 0.53}/>
}

export function TowerScene({view,onStatus,onError,experience,onReady,onShell}) {
  const [playerRuntime,setPlayerRuntime]=useState(null)
  const [routeData,setRouteData] = useState(null)
  const cinematic = !!experience
  const [rig,setRig] = useState(null)
  const [models,setModels] = useState([])
  const {scene,gl,camera,invalidate} = useThree()

  useEffect(() => {
    let active = true
    let probe,plaza,irradiance,world
    async function open() {
      const contracts = cinematic ? Promise.all([readJSON('camera_paths'),readJSON('elevator_contract'),contactAtlas()]) : null
      const first = loadModel(visualModels[0])
      const [texture,sourceRig] = await loadLighting()
      if (!active) return
      // Three owns the mutable scene and renderer.
      // oxlint-disable-next-line react/immutability
      scene.background = texture
      // The PMREM generator temporarily binds its render target and restores the renderer.
      // oxlint-disable-next-line react/immutability
      probe = studioProbe(gl,texture,sourceRig)
      scene.environment = probe.texture
      scene.environmentIntensity = cinematic?.62:1
      scene.backgroundIntensity = cinematic?.54:.55
      // oxlint-disable-next-line react/immutability
      gl.shadowMap.autoUpdate = false
      setRig(sourceRig)
      const priority = ['floor_01_reception.glb','elevator.glb','environment.glb']
      const next = visualModels.slice(1).filter(name=>!priority.includes(name))
      const prepared=new Set()
      const floorName=id=>visualModels.find(name=>name.startsWith('floor_'+id.slice(1)+'_'))
      function prioritize(id){const index=next.indexOf(floorName(id));if(index>0)next.unshift(...next.splice(index,1))}
      const loaded = [await first]
      if (!active) return
      if (contracts) {
        const [paths,contract,atlas]=await contracts
        if (!active) return
        gradeArchitecture(loaded[0])
        applyContact(loaded[0],atlas)
        irradiance=buildIrradiance(sourceRig)
        applyIrradiance(loaded[0],irradiance)
        setRouteData({paths,contract})
      }
      setModels([...loaded])
      gl.shadowMap.needsUpdate = true
      const shellPaint=presented().then(()=>{
        if(active){performance.mark('tower-shell');onShell?.()}
      })
      if (!active) return
      onStatus('Loading district and interiors')
      // Publish completed models without removing the installed collision roots.
      async function prepare(name) {
        const model = await loadModel(name)
        if (!active) return
        if (name === 'environment.glb') {
          // The distant district sees the sky, beyond the tower studio fixtures.
          model.scene.traverse(node => {
            if (node.isMesh && node.material.isMeshStandardMaterial) {
              node.material.envMap = texture
              node.material.envMapIntensity = cinematic?.44:.62
            }
          })
        }
        if(cinematic){
          gradeArchitecture(model)
          if(plaza)reflectPlaza(plaza,[model])
          applyIrradiance(model,irradiance,name==='environment.glb')
          if(name==='elevator.glb'){
            // Isolate the satin landing leaves from the other authored Edge/Gold trim.
            const finishes=new Map()
            model.scene.traverse(node=>{
              if(!/^Elevator_(F\d\d_)?Door_/.test(node.userData.name||node.name))return
              node.traverse(part=>{
                if(!part.isMesh || !['Edge','Gold'].includes(part.material.name))return
                const source=part.material
                if(!finishes.has(source)){
                  const satin=source.clone()
                  satin.roughness=source.name==='Edge'?.61:.48
                  satin.envMap=probe.texture
                  satin.envMapIntensity=.46
                  satin.metalness=Math.min(satin.metalness,.71)
                  finishes.set(source,satin)
                }
                part.material=finishes.get(source)
              })
            })
          }
          model.scene.traverse(node=>{
            const m=node.material
            if(!m?.isMeshStandardMaterial||m.transparent)return
            if(/Calacatta Honed|Satin black nickel|Bluestone|brushed bronze/i.test(m.name))m.roughness=Math.max(m.roughness,.29)
          })
        }
        prepared.add(name)
        loaded.push(model)
        setModels([...loaded,...collisions])
        onStatus(loaded.length+' of '+visualModels.length+' visual assets')
        invalidate()
      }
      let collisions=[]
      const runtimeData=cinematic?Promise.all([import('../player/simulation'),readJSON('collision_manifest'),readJSON('interaction_manifest'),readJSON('camera_anchors')]):null
      const collisionLoad = loadCollisions()
      await shellPaint
      await Promise.all(priority.map(prepare))
      if (!active) return
      gl.shadowMap.needsUpdate = true
      invalidate()
      await presented()
      if (!active) return

      const collisionModels = await collisionLoad
      if (active) {
        collisions=collisionModels
        setModels([...loaded,...collisionModels])
        performance.mark('tower-collisions-ready')
        if(cinematic){
          // Compile the already assembled scene, including currently off-camera
          // materials, before the first interactive camera traversal.
          plaza=await plazaReflection(gl,scene)
          if(!active){plaza.dispose();return}
          reflectPlaza(plaza,loaded)
          invalidate()
          await warmVisible(gl,camera,scene,loaded)
          if(!active)return
          performance.mark('entrance-prewarmed')
          const [physics,manifest,items,anchors]=await runtimeData
          if(!active)return
          const [paths,contract]=await contracts
          const destination=paths.paths.find(p=>p.id==='cinematic.enter').control_points.at(-1).position
          world=await physics.createSimulation([...loaded,...collisionModels],manifest,new Vector3(...destination),find=>bindElevator(contract,find,id=>prepared.has(floorName(id)),prioritize))
          if(!active){world.free();return}
          setPlayerRuntime({sim:world,items,anchors,paths,prioritize,prepared:id=>prepared.has(floorName(id))})
          performance.mark('player-prepared')
        }
        onReady?.()
        // Every collider is installed before entry. Upper fit-outs stream independently.
        while(next.length){
          await presented()
          if(!active)return
          await prepare(next.shift())
        }
        if(!active)return
        gl.shadowMap.needsUpdate=true
        invalidate()
        await presented()
        performance.mark('tower-ready')
        performance.mark('district-complete')
        onStatus('')
      }
    }
    open().catch(error => {if (active) onError(error.message)})
    return () => {active=false;world?.free();probe?.dispose();plaza?.dispose();irradiance?.dispose()}
  },[scene,gl,invalidate,onStatus,onError,onReady,onShell,cinematic,camera])
  const presentation=useMemo(()=>rig && cinematic ? presentationLights(rig) : null,[rig,cinematic])
  const lights=useMemo(()=>presentation?.lights || (rig ? fixtures(rig,view===8?0:view) : []),[rig,view,presentation])
  return <>
    {cinematic ? routeData && presentation && <Journey mixLights={presentation.mix} {...experience} {...routeData} models={models}/> : <Camera view={view}/>}
    {experience?.phase==='exterior' && experience.canEnter && routeData && <EntrancePick models={models} contract={routeData.contract} onEnter={experience.onEnter} onHover={experience.onHover} onFloor={experience.onFloor} onDiscover={experience.onDiscover} selected={experience.selected} levels={experience.levels}/>}
    {experience?.phase==='reception' && playerRuntime && <Player runtime={playerRuntime} controlsRef={experience.controlsRef} onMode={experience.onMode} onExhibit={experience.onExhibit} onNear={experience.onNear} onLift={experience.onLift} navigation={experience.navigation} onFloorChange={experience.onFloorChange}/>}
    {cinematic && <fogExp2 attach="fog" args={['#142338',0.0082]}/>}
    <hemisphereLight args={['#c2d4ef','#b89776',0.16]}/>
    <directionalLight position={[-25,42,26]} intensity={cinematic?.53:.46} color="#ffdbb0" castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-32} shadow-camera-right={32} shadow-camera-top={38} shadow-camera-bottom={-32} shadow-camera-far={120} shadow-normalBias={cinematic?.01:.016} shadow-bias={-0.00015}/>
    {lights.map(light => <primitive key={light.uuid} object={light}/>)}
    {models.map(model => <primitive key={model.scene.uuid} object={model.scene}/>)}
  </>
}
