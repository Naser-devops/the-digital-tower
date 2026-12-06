import { InstancedMesh, Mesh, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Render-only substitutes. Every original node remains addressable in its authored hierarchy.
export function batchStatic(model, name, info, protectedNames) {
  const root = model.scene
  root.updateMatrixWorld(true)
  const moving = new Set(model.parser.json.animations?.flatMap(a => a.channels.map(c => c.target.node)) || [])
  const groups = new Map()
  const position = new Vector3()
  function visit(node, protectedBranch) {
    const ref = model.parser.associations.get(node)
    const keep = protectedBranch || /^Lift_Indicator_F0[1-6]$/.test(node.name) || moving.has(ref?.nodes) || protectedNames.has(node.userData.name || node.name)
    if (!keep && node.isMesh && !node.children.length && !node.isSkinnedMesh && !node.morphTargetInfluences &&
        !node.material.transparent && !node.material.transmission && node.matrixWorld.determinant() > 0 &&
        !node.geometry.groups.length && !Array.isArray(node.material)) {
      const geo = node.geometry
      geo.computeBoundingSphere()
      position.copy(geo.boundingSphere.center).applyMatrix4(node.matrixWorld)
      const span = name === 'environment.glb' ? 48 : 24
      const cell = [Math.floor((position.x+3)/span),Math.floor((position.y+.5)/span),Math.floor((position.z+15)/span)]
      const layout = Object.entries(geo.attributes).sort().map(([key,a]) => [key,a.itemSize,a.normalized,a.array.constructor.name])
      const key = JSON.stringify([cell,node.material.uuid,layout,!!geo.index,node.castShadow,node.receiveShadow])
      if (!groups.has(key)) groups.set(key,[])
      const id = ref?.meshes === undefined ? geo.uuid : ref.meshes+'/'+(ref.primitives ?? 0)
      groups.get(key).push({node,shape:info.duplicates[id] || id})
    }
    for (const child of node.children) visit(child,keep)
  }
  visit(root,name === 'elevator.glb')
  const stats = {instancedSources:0,mergedSources:0,batches:0}
  function attach(proxy, sources) {
    proxy.name = 'Render batch · '+sources[0].name
    proxy.castShadow = sources[0].castShadow
    proxy.receiveShadow = sources[0].receiveShadow
    proxy.userData.sourceIds = sources.map(n => n.uuid)
    for (const node of sources) node.visible = false
    root.add(proxy)
    stats.batches++
  }
  for (const entries of groups.values()) {
    const byShape = Map.groupBy(entries,e => e.shape)
    const singles = []
    for (const set of byShape.values()) {
      const nodes = set.map(e => e.node)
      if (nodes.length < 3 || nodes.length*nodes[0].geometry.attributes.position.count<18000) { singles.push(...nodes); continue }
      const batch = new InstancedMesh(nodes[0].geometry,nodes[0].material,nodes.length)
      nodes.forEach((node,i) => batch.setMatrixAt(i,node.matrixWorld))
      batch.computeBoundingSphere()
      attach(batch,nodes)
      stats.instancedSources += nodes.length
    }
    if (singles.length < 2) continue
    const pieces = singles.map(node => node.geometry.clone().applyMatrix4(node.matrixWorld))
    const merged = mergeGeometries(pieces)
    if (!merged) continue
    merged.computeBoundingSphere()
    const proxy = new Mesh(merged,singles[0].material)
    let end = 0
    proxy.userData.triangleEnds = pieces.map(g => end += (g.index?.count ?? g.attributes.position.count)/3)
    attach(proxy,singles)
    stats.mergedSources += singles.length
    pieces.forEach(g => g.dispose())
  }
  return stats
}
