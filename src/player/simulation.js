import R from '@dimforge/rapier3d-compat'
import {Matrix4,Quaternion,Vector3} from 'three'

const initialized=R.init()
const step=1/60
const v=new Vector3()

// glTF splits vertices at shading seams. Weld coincident positions when finding
// the connected solids so a cabin's doorway remains an opening.
function islands(vertices,indices){
  const parents=new Map()
  const keys=Array.from({length:vertices.length/3},(_,i)=>vertices.slice(i*3,i*3+3).join(','))
  function root(key){
    let p=key
    while(parents.has(p))p=parents.get(p)
    if(key!==p)parents.set(key,p)
    return p
  }
  for(let i=0;i<indices.length;i+=3){
    const a=root(keys[indices[i]])
    for(const idx of [indices[i+1],indices[i+2]]){
      const b=root(keys[idx])
      if(b!==a)parents.set(b,a)
    }
  }
  const groups=new Map()
  keys.forEach((key,i)=>{
    const id=root(key)
    if(!groups.has(id))groups.set(id,[])
    groups.get(id).push(...vertices.subarray(i*3,i*3+3))
  })
  return [...groups.values()].map(points=>R.ColliderDesc.convexHull(new Float32Array(points)))
}

export async function createSimulation(models,manifest,eye,makeElevator){
  await initialized
  const world=new R.World({x:0,y:-9.81,z:0})
  world.timestep=step
  const names=new Map(), movers=[]
  const dynamicNames=new Set(manifest.dynamic_bodies.map(d=>d.collider))
  const roots=models.map(m=>m.scene)
  const authored=new Map()
  roots.forEach(scene=>scene.traverse(n=>{if(n.userData.name)authored.set(n.userData.name,n)}))
  const find=name=>{
    if(authored.has(name))return authored.get(name)
    for(const root of roots){const n=root.getObjectByName(name);if(n)return n}
    throw Error('Missing physics node '+name)
  }
  function install(name,kind,target){
    const node=find(name)
    node.updateWorldMatrix(true,true)
    const matrix=new Matrix4(), inverse=node.matrixWorld.clone().invert()
    let body
    if(target){
      const visual=find(target),pos=visual.getWorldPosition(new Vector3()),rot=visual.getWorldQuaternion(new Quaternion())
      body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x,pos.y,pos.z).setRotation(rot))
      movers.push({body,visual,pos,rot})
    }
    node.traverse(mesh=>{
      if(!mesh.isMesh)return
      // A cabin contains independently driven door proxies. Each mesh belongs
      // to its nearest manifest body and must be installed exactly once.
      if(body){
        for(let parent=mesh;parent!==node;parent=parent.parent){
          if(dynamicNames.has(parent.userData.name||parent.name))return
        }
      }
      matrix.copy(mesh.matrixWorld)
      if(body)matrix.premultiply(inverse)
      const att=mesh.geometry.attributes.position
      const points=new Float32Array(att.count*3)
      for(let i=0;i<att.count;i++)v.fromBufferAttribute(att,i).applyMatrix4(matrix).toArray(points,i*3)
      const indices=Uint32Array.from(mesh.geometry.index?.array||Array.from({length:att.count},(_,i)=>i))
      const desc=kind==='mesh'?[R.ColliderDesc.trimesh(points,indices)]:kind==='hull'?[R.ColliderDesc.convexHull(points)]:islands(points,indices)
      for(const part of desc){
        if(!part)throw Error('Invalid convex collider '+name)
        const collider=world.createCollider(part,body)
        names.set(collider.handle,name)
      }
    })
  }
  try{
    manifest.static_nodes.forEach(n=>install(n,'mesh'))
    manifest.supplemental_static_nodes.forEach(n=>install(n,'hull'))
    manifest.dynamic_bodies.forEach(d=>install(d.collider,'parts',d.target))
  }catch(error){world.free();throw error}
  const {radius_m:radius,eye_height_m:eyeHeight,step_height_m:stepHeight}=manifest.capsule
  const halfHeight=.9, eyeOffset=eyeHeight-halfHeight
  const player=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
  const capsule=world.createCollider(R.ColliderDesc.capsule(halfHeight-radius,radius),player)
  const controller=world.createCharacterController(.009)
  controller.enableAutostep(stepHeight,.09,false)
  controller.enableSnapToGround(stepHeight+.015)
  controller.setMaxSlopeClimbAngle(Math.PI*.265)
  const safe=eye.clone(),position=eye.clone()
  let vy=0,grounded=false,lastHit=null
  function syncMovingBodies(){
    for(const {body,visual,pos,rot} of movers){
      visual.getWorldPosition(pos);visual.getWorldQuaternion(rot)
      body.setNextKinematicTranslation(pos);body.setNextKinematicRotation(rot)
    }
  }
  function bodyError(){
    let error=0
    for(const {body,visual,pos} of movers){
      visual.getWorldPosition(pos)
      const actual=body.translation()
      error=Math.max(error,Math.hypot(actual.x-pos.x,actual.y-pos.y,actual.z-pos.z))
    }
    return error
  }
  function place(p){
    syncMovingBodies()
    player.setTranslation({x:p.x,y:p.y-eyeOffset,z:p.z},true)
    world.step()
    position.copy(p)
    vy=0
    grounded=false
  }
  const elevator=makeElevator?.(find)
  place(eye)
  return {
    clearSegment(a,b){
      const y=b[1]-eyeOffset,dx=b[0]-a[0],dz=b[2]-a[2]
      const hit=world.castShape({x:a[0],y:y+.07,z:a[2]},player.rotation(),{x:dx,y:0,z:dz},capsule.shape,1,false,undefined,undefined,capsule)
      if(hit&&hit.toi<1)return false
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.45))
      for(let i=1;i<=steps;i++){
        const t=i/steps
        const support=world.castRay(new R.Ray({x:a[0]+t*dx,y:b[1]-eyeHeight+.25,z:a[2]+t*dz},{x:0,y:-1,z:0}),.48,true,undefined,undefined,capsule)
        if(!support)return false
      }
      return true
    },
    position,elevator,bodyError, get grounded(){return grounded},get lastHit(){return lastHit},
    place, free(){world.free()},
    tick(dx,dz){
      const carry=elevator?.advance(step,position,radius,bodyError)??0
      syncMovingBodies()
      vy=grounded?-.8:Math.max(-12,vy-9.81*step)
      controller.computeColliderMovement(capsule,{x:dx,y:vy*step,z:dz})
      const d=controller.computedMovement(),p=player.translation()
      const wasGrounded=grounded
      grounded=controller.computedGrounded()
      lastHit=null
      for(let i=0;i<controller.numComputedCollisions();i++){
        const hit=controller.computedCollision(i)
        if(hit.collider && Math.abs(hit.normal1.y)<.65)lastHit=names.get(hit.collider.handle)
      }
      // The compact stair treads are narrower than the capsule diameter. When
      // Rapier stalls on an authored riser, sweep up, across, then down. Every
      // leg checks the entire capsule, including overhead and side clearance.
      if(wasGrounded && /^Collider_(Stair_F|Approach)/.test(lastHit) && Math.hypot(d.x,d.z)<Math.hypot(dx,dz)*.85){
        const orientation=player.rotation(),shape=capsule.shape
        const sweep=(at,velocity,limit)=>world.castShape(at,orientation,velocity,shape,limit,false,undefined,undefined,capsule)
        const lift=stepHeight+.012
        const raised={x:p.x,y:p.y+lift,z:p.z}
        const over={x:p.x+dx,y:raised.y,z:p.z+dz}
        if(!sweep(p,{x:0,y:1,z:0},lift)&&!sweep(raised,{x:dx,y:0,z:dz},1)){
          const floor=sweep(over,{x:0,y:-1,z:0},lift+.025)
          if(floor && floor.toi>=.009 && lift-floor.toi<=stepHeight){
            d.x=dx;d.z=dz;d.y=lift-floor.toi+.009
            grounded=true
          }
        }
      }
      // Rapier has already resolved walking against the previous cabin pose. During
      // travel the flat cabin floor supplies vertical support at its new elevation.
      player.setNextKinematicTranslation({x:p.x+d.x,y:carry?elevator.state.height+eyeHeight+.009-eyeOffset:p.y+d.y,z:p.z+d.z})
      world.step()
      const next=player.translation()
      position.set(next.x,next.y+eyeOffset,next.z)
      if(!Number.isFinite(position.lengthSq())||position.y < -4||Math.abs(position.x)>80||Math.abs(position.z)>80)place(safe)
      else if(grounded&&!elevator?.aboard(position))safe.copy(position)
    },
    visible(origin,direction,distance){
      const hit=world.castRay(new R.Ray(origin,direction),distance,true,undefined,undefined,capsule)
      return !hit||hit.toi>=distance-.16
    }
  }
}
