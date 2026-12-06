import { CircleGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, Vector3 } from 'three'

// Capture only the three broad studio sources into the reflection probe.
// Finite-distance task lights stay live. The camera always sees the original sky.
export function studioProbe(renderer, sky, rig) {
  const studio = new Scene()
  studio.background = sky
  studio.backgroundIntensity = 0.62
  for (const item of rig.lights.filter(l => ['Moon_Broad','Key_West','Rim_East'].includes(l.name))) {
    const radiance = item.energy_blender / (Math.PI * item.size_m ** 2)
    const disk = new Mesh(new CircleGeometry(item.size_m/2,64),new MeshBasicMaterial({
      color:new Color(...item.color_linear).multiplyScalar(radiance),toneMapped:false
    }))
    disk.position.fromArray(item.position)
    disk.lookAt(new Vector3(...item.direction).add(disk.position))
    studio.add(disk)
  }
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(studio,0,0.1,200,{position:new Vector3(9,11,-7)})
  generator.dispose()
  for (const disk of studio.children) {
    disk.material.dispose()
    disk.geometry.dispose()
  }
  return target
}
