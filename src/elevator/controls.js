import {Raycaster,Vector2,Vector3} from 'three'

// Resolve the actual release meshes. Button faces and their separate engravings
// share a command, while the cabinet and unrelated decorative trim do not.
export function liftControls(scene,items,camera,canvas,sim){
  const ray=new Raycaster(),ndc=new Vector2(),point=new Vector3(),direction=new Vector3()
  const controls=[],byMesh=new Map(),materials=new Map()
  let selected=null
  for(const item of items.filter(i=>['lift_call','floor_button'].includes(i.object_type))){
    const face=scene.getObjectByName(item.surface_node)
    if(!face)throw Error('Missing lift control '+item.surface_node)
    const control={item,face,id:item.object_id.slice(-3),cabin:item.object_type==='floor_button'}
    controls.push(control)
    for(const part of [face,scene.getObjectByName(item.surface_node+'_Engraving')]){
      part?.traverse(n=>{if(n.isMesh)byMesh.set(n,control)})
    }
  }
  const meshes=[...byMesh.keys()]
  function available(c){
    if(c.cabin!==sim.elevator.aboard(sim.position))return false
    c.face.getWorldPosition(point)
    direction.copy(point).sub(camera.position)
    const distance=direction.length()
    return distance<2.15&&sim.visible(camera.position,direction.normalize(),distance)
  }
  function pick(x,y){
    const rect=canvas.getBoundingClientRect()
    ndc.set(x===undefined?0:2*(x-rect.left)/rect.width-1,y===undefined?0:1-2*(y-rect.top)/rect.height)
    ray.setFromCamera(ndc,camera);ray.far=2.15
    const hit=ray.intersectObjects(meshes,false)[0]
    const c=hit&&byMesh.get(hit.object)
    return c&&available(c)?c:null
  }
  function nearby(){
    const hit=pick()
    if(hit)return hit
    return controls.find(c=>!c.cabin&&available(c))??null
  }
  function highlight(c){
    if(c===selected)return
    for(const [n,original] of materials){n.material.dispose();n.material=original}
    materials.clear();selected=c
    if(c)c.face.traverse(n=>{
      if(!n.material?.emissive)return
      materials.set(n,n.material);n.material=n.material.clone()
      n.material.emissive.set('#d1a66a');n.material.emissiveIntensity=.55
    })
  }
  function activate(c){return c&&available(c)&&sim.elevator.state.request(c.id)}
  return {pick,nearby,highlight,activate,choose(id){return activate(controls.find(c=>c.cabin&&c.id===id))}}
}
