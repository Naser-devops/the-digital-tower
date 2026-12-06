import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Group,Matrix4} from 'three'
const root='public/tower/',manifest=JSON.parse(await readFile(root+'collision_manifest.json','utf8'))
const models=[]
for(const file of [manifest.static_asset,manifest.supplemental_static_asset,manifest.dynamic_asset]){
  const buffer=await readFile(root+'models/'+file)
  models.push(await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),''))
}
// Load only the authored hierarchy for the visual targets in this headless test.
for(const file of ['tower_exterior.glb','elevator.glb']){
  const bytes=await readFile(root+'models/'+file)
  const data=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  const nodes=data.nodes.map(n=>{
    const node=new Group()
    node.name=n.name
    if(n.translation)node.position.fromArray(n.translation)
    if(n.rotation)node.quaternion.fromArray(n.rotation)
    if(n.scale)node.scale.fromArray(n.scale)
    if(n.matrix)new Matrix4().fromArray(n.matrix).decompose(node.position,node.quaternion,node.scale)
    return node
  })
  data.nodes.forEach((n,i)=>n.children?.forEach(j=>nodes[i].add(nodes[j])))
  const scene=new Group()
  data.scenes[data.scene||0].nodes.forEach(i=>scene.add(nodes[i]))
  models.push({scene})
}
export {models,manifest,root}
