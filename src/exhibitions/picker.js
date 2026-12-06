import {Box3,Raycaster,Vector2,Vector3} from 'three'

// Start with the authored screen volumes so a miss never raycasts the district.
export function exhibitionPicker(items,scene,camera,canvas,sim){
  const ray=new Raycaster(),point=new Vector2(),direction=new Vector3()
  const displays=items.filter(i=>i.object_type==='hotspot'&&i.surface_bounds_at_rest).map(item=>{
    const bounds=item.surface_bounds_at_rest
    return {item,box:new Box3(new Vector3(...bounds.min),new Vector3(...bounds.max)),mesh:null}
  })
  return function pick(x,y){
    const rect=canvas.getBoundingClientRect()
    if(x===undefined)point.set(0,0)
    else point.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height)
    ray.setFromCamera(point,camera);ray.far=2.6
    let first=null,chosen=null
    for(const display of displays){
      if(display.box.distanceToPoint(camera.position)>ray.far||!ray.ray.intersectsBox(display.box))continue
      if(!display.mesh){
        scene.getObjectByName(display.item.surface_node)?.traverse(n=>{
          if(n.material?.name==='Portfolio | '+display.item.surface_node)display.mesh=n
        })
      }
      const mesh=display.mesh
      if(!mesh)continue
      let visible=true
      for(let n=mesh;n;n=n.parent)if(!n.visible)visible=false
      if(!visible)continue
      // Only the side facing the authored approach is interactive.
      direction.fromArray(display.item.approach_eye).sub(directionFrom(display.item.target))
      direction.y=0
      if(direction.dot(camera.position.clone().sub(directionFrom(display.item.target)))<=0)continue
      const hit=ray.intersectObject(mesh,false)[0]
      if(hit&&(!first||hit.distance<first.distance)){first=hit;chosen=display.item}
    }
    if(!first||!sim.visible(ray.ray.origin,ray.ray.direction,first.distance))return null
    ray.far=first.distance-.015
    let blocked=false
    scene.traverseVisible(n=>{
      if(blocked||!n.isMesh||n===first.object||!n.material.visible)return
      if(ray.intersectObject(n,false).length)blocked=true
    })
    return blocked?null:chosen
  }
}
function directionFrom(array){return new Vector3(...array)}
