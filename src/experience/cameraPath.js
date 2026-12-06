import {MathUtils,Matrix4,Quaternion,Vector3} from 'three'

const up=new Vector3(0,1,0)
export const smooth=t=>t*t*(3-2*t)
const clamp=t=>MathUtils.clamp(t,0,1)

export function preparePath(path){
  const points=path.control_points.map(p=>{
    const eye=new Vector3(...p.position),target=new Vector3(...p.look_at)
    return {...p,eye,target,rotation:new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(eye,target,up))}
  })
  let distance=0
  points.forEach((p,i)=>{
    if(i)distance+=p.eye.distanceTo(points[i-1].eye)
    p.distance=distance
  })
  return {...path,points,distance}
}

export function follow(camera,path,t,distanceBased=false){
  const value=clamp(t)*(distanceBased?path.distance:1)
  const field=distanceBased?'distance':'u'
  const end=path.points.findIndex(p=>p[field]>=value)
  const i=end<0?path.points.length-1:end
  const b=path.points[i],a=path.points[Math.max(0,i-1)]
  const k=a===b?0:(value-a[field])/(b[field]-a[field])
  camera.position.lerpVectors(a.eye,b.eye,k)
  camera.quaternion.slerpQuaternions(a.rotation,b.rotation,smooth(k))
}

// Use the shortest arc around the building before descending onto the authored
// plaza path. A straight chord from the rear would pass through occupied floors.
export function captureApproach(camera,center,destination){
  const relative=camera.position.clone().sub(center)
  const arrival=destination.eye.clone().sub(center)
  const startAngle=Math.atan2(relative.x,relative.z)
  const endAngle=Math.atan2(arrival.x,arrival.z)
  const turn=Math.atan2(Math.sin(endAngle-startAngle),Math.cos(endAngle-startAngle))
  const startRadius=Math.hypot(relative.x,relative.z)
  return {
    origin:camera.position.clone(),rotation:camera.quaternion.clone(),center,destination,
    startAngle,turn,startRadius,endRadius:Math.hypot(arrival.x,arrival.z),
    duration:3.9+Math.abs(turn)*1.9+Math.max(0,startRadius-40)*.042,
    fov:camera.fov,offsetX:camera.view?.enabled?camera.view.offsetX/camera.view.fullWidth:0,
    offsetY:camera.view?.enabled?camera.view.offsetY/camera.view.fullHeight:0,
    matrix:new Matrix4(),look:new Vector3(),aim:new Quaternion()
  }
}

export function approach(camera,shot,t){
  const p=smooth(clamp(t))
  const turn=smooth(clamp(p/0.77))
  const angle=shot.startAngle+shot.turn*turn
  const radius=MathUtils.lerp(shot.startRadius,shot.endRadius,p)
  camera.position.set(shot.center.x+Math.sin(angle)*radius,
    MathUtils.lerp(shot.origin.y,shot.destination.eye.y,p),shot.center.z+Math.cos(angle)*radius)
  shot.look.lerpVectors(shot.center,shot.destination.target,p)
  shot.aim.setFromRotationMatrix(shot.matrix.lookAt(camera.position,shot.look,up))
  camera.quaternion.slerpQuaternions(shot.rotation,shot.aim,smooth(clamp(t*3)))
}
