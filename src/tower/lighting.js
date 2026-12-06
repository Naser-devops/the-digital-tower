import { Color, SpotLight, PointLight, Vector3 } from 'three'

// Represent the broad pools of the offline rig with finite, softly edged cones.
// Limit the active fixtures by camera so every view shares one shader signature.
export function fixtures(rig, view, cinematic=false) {
  const local = [
    /Golden Grounded Entry|Lobby Soft Recessed Pool$|F0[2-5] reflected reveal|Pergola lounge wash$/,
    /Lobby Soft Recessed Pool|Concierge Portrait|Lounge Linen Wash|Walnut Wall Wash/,
    ...[2,3,4,5,6].map(n => new RegExp('F0' + n + '(_P02| reflected reveal|_Pool)')),
    /Lift concealed|cabin panel|F01 reflected reveal|Lobby Soft Recessed Pool/
  ][view]
  const outside = /entry bronze reveal|rear blue hour fill|west grazing reflection/
  const selected = [...rig.lights.filter(l => outside.test(l.name)), ...rig.lights.filter(l => local.test(l.name))].slice(0,10)
  const pools = selected.map(item => {
    const accent=cinematic && /reflected reveal/.test(item.name)
    const gain = accent ? 0.88 : view === 0 && /reveal|Pool|wash|Entry/.test(item.name) ? 0.38 : 0.19
    const light = new SpotLight(new Color(...item.color_linear), item.energy_blender * gain, 55, 1.12, 0.86, 2)
    light.position.fromArray(item.position)
    light.target.position.copy(light.position).add(new Vector3(...item.direction))
    if(accent)light.target.position.set(10,item.position[1]-1.6,-7)
    light.target.updateMatrixWorld()
    return light
  })

  // Approximate diffuse return from the illuminated floor in the fixed camera studies.
  {
    const height = [0,0,5,9,13,17,21,0][view]
    const cabin = view === 7
    const bounce = new PointLight(view === 0 ? '#ffba80' : cabin ? '#ffe4bc' : '#ffddbb', view === 0 ? 16 : cabin ? 1.6 : 14, cabin ? 4 : 20, 2)
    bounce.position.set(cabin ? 2.1 : 10, height + 1.1, -6.7)
    pools.push(bounce)
  }
  return pools
}




// Interpolate fixed slots so entering the lobby changes light gradually without
// recompiling for a second set of lights or illuminating the whole city twice.
export function presentationLights(rig){
  const setup=(names,bounce)=> {
    const lamps=names.map(([pattern,gain])=>{
      const data=rig.lights.find(l=>pattern.test(l.name))
      const lamp=new SpotLight(new Color(...data.color_linear),data.energy_blender*gain,48,1.12,.86,2)
      lamp.position.fromArray(data.position)
      lamp.target.position.copy(lamp.position).add(new Vector3(...data.direction))
      lamp.target.updateMatrixWorld()
      return lamp
    })
    const fill=new PointLight(bounce.color,bounce.energy,16,2)
    fill.position.fromArray(bounce.position)
    return [...lamps,fill]
  }
  const ext=setup([[/entry bronze reveal/,.36],[/Golden Grounded Entry/,.46],[/Pergola lounge wash$/,.56]],{color:'#fff1d9',energy:7,position:[8,1.6,-3]})
  const lobby=setup([[/Concierge Portrait/,.19],[/Lounge Linen Wash/,.19],[/Lobby Soft Recessed Pool$/,.27]],{color:'#f7eee2',energy:3,position:[9,2.8,-3.8]})
  const lights=ext.map(l=>l.clone())
  function mix(t){
    lights.forEach((l,i)=>{
      const a=ext[i],b=lobby[i]
      l.position.lerpVectors(a.position,b.position,t)
      l.color.lerpColors(a.color,b.color,t)
      l.intensity=a.intensity+(b.intensity-a.intensity)*t
      if(l.isSpotLight){l.target.position.lerpVectors(a.target.position,b.target.position,t);l.target.updateMatrixWorld()}
    })
  }
  mix(0)
  return {lights,mix}
}
