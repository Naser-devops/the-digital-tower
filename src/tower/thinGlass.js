const variants = new WeakMap()

// These approved panes have zero optical thickness. Composite the view through the
// pane directly and retain its rough dielectric reflection, without sampling a
// second, opaque-only framebuffer that omits other glass and transparent leaves.
export function thinGlass(material) {
  if (!material.transmission || material.thickness || material.transmissionMap) return material
  if (variants.has(material)) return variants.get(material)
  const glass = material.clone()
  glass.transmission = 0
  glass.transparent = true
  glass.depthWrite = false
  glass.forceSinglePass = true
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float nv = saturate(dot(normal, normalize(vViewPosition)));
      float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
      float fresnel = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
      diffuseColor.a = clamp(0.012 + fresnel, 0.0, 1.0);
      outgoingLight = diffuseColor.rgb * 0.016 +
        (reflectedLight.directSpecular + reflectedLight.indirectSpecular) / diffuseColor.a;
      #include <opaque_fragment>
    `)
  }
  variants.set(material,glass)
  return glass
}

