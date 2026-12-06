import {Group} from 'three'

// Prewarm one representative per visible material and vertex layout. The group
// is compile-only; source nodes keep their approved parent and world transform.
export function warmVisible(gl,camera,scene,models){
  const group=new Group(), seen=new Set()
  for(const model of models)model.scene.traverseVisible(node=>{
    if(!node.isMesh)return
    const geometry=node.geometry
    const key=[node.material.uuid,node.type,!!node.isInstancedMesh,!!node.instanceColor,...Object.entries(geometry.attributes).map(([name,a])=>name+a.itemSize)].join('/')
    if(seen.has(key))return
    seen.add(key)
    group.children.push(node)
  })
  return gl.compileAsync(group,camera,scene)
}
