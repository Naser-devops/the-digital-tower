import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import delivery from './delivery.json'
import {appUrl} from '../paths'
import { batchStatic } from './batchStatic'
import { thinGlass } from './thinGlass'

export const root = appUrl('/tower/')
export const readJSON = async name => {
  const res = await fetch(root+name+'.json')
  if (!res.ok) throw Error('Could not load '+name)
  return res.json()
}
const models = new Map()
const images = new Map()
export const visualModels = ['tower_exterior.glb','environment.glb',...Object.keys(delivery).filter(n=>n.startsWith('floor_')),'elevator.glb']
let protectedNodes
function sourceNames() {
  return protectedNodes ??= readJSON('interaction_manifest').then(items => new Set(items.flatMap(i => [i.object_id,i.surface_node])))
}

async function readModel(name) {
  const meta = delivery[name]
  const loader = new GLTFLoader()
  loader.register(parser => {
    // Seed Three's image source cache only for byte-identical embedded images.
    // loadTextureImage still applies the GLB's own sampler, UV and color space.
    for(const image of parser.json.images||[]){
      if(/^F0[1-6]_Screen_[A-Za-z]+$/.test(image.name)){
        delete image.bufferView
        image.uri=new URL(appUrl('/portfolio/screens/'+image.name+'.jpg'),location.origin).href
      }
    }
    const load = parser.loadImageSource.bind(parser)
    parser.loadImageSource = (i,backend) => {
      const key = parser.json.images[i].uri || meta.images[i]
      if (!key) return load(i,backend)
      if (!images.has(key)) images.set(key,load(i,backend).catch(error => {images.delete(key);throw error}))
      return images.get(key).then(texture => texture.clone())
    }
    return {name:'DigitalTowerImageCache'}
  })
  const url = root+'models/'+name+'?v='+meta.revision
  const response = await fetch(url,{cache:'force-cache'})
  if (!response.ok) throw Error('Could not load '+name)
  const buffer = await response.arrayBuffer()
  performance.mark('fetched:'+name)
  const model = await loader.parseAsync(buffer,root+'models/')
  performance.mark('parsed:'+name)
  const hidden = name.includes('collision')
  model.scene.visible = !hidden
  if (!hidden) {
    model.scene.traverse(node => {
      if (!node.isMesh) return
      node.castShadow = name !== 'environment.glb' && !node.material.transmission
      node.receiveShadow = true
      node.material = thinGlass(node.material)
    })
    model.scene.userData.batchStats = batchStatic(model,name,meta,await sourceNames())
  }
  performance.mark('prepared:'+name)
  return model
}

export function loadModel(name) {
  if (!models.has(name)) models.set(name,readModel(name).catch(error => {models.delete(name);throw error}))
  return models.get(name)
}

export function loadCollisions() {
  return Promise.all(Object.keys(delivery).filter(n=>n.includes('collision')).map(loadModel))
}


