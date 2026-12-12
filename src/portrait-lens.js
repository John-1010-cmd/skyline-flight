import * as T from 'three'

// Layer 1 is the same landscape the lake reflects. Separate the pilots and
// transparent exhaust before softening distant scenery, avoiding bright
// fringes around their silhouettes. Gates and instruments stay sharp.
export function portraitLens(scene) {
  scene.traverse((node) => {
    if (!node.layers.isEnabled(1) || node.isLight) node.layers.enable(2)
  })
  const size = new T.Vector2()
  const plate = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const lens = new T.ShaderMaterial({
    depthFunc: T.AlwaysDepth,
    uniforms: {
      image: { value: plate.texture },
      zBuffer: { value: plate.depthTexture },
      invDepth: { value: new T.Vector2() },
      stepUV: { value: new T.Vector2() },
      aperture: { value: 0 },
    },
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image,zBuffer;
      uniform vec2 invDepth,stepUV;
      uniform float aperture;
      void main(){
        float z = texture2D(zBuffer,coord).x;
        // Focus distance divided by view-space distance, recovered directly
        // from the perspective depth buffer. Keep the water next to us sharp.
        float ratio = mix(invDepth.x,invDepth.y,z);
        float radius = aperture*smoothstep(.19,.99,abs(ratio-1.));
        float mip = log2(max(1.,radius*.64));
        vec2 offset = stepUV*radius*.44;
        vec3 c = textureLod(image,coord,mip).rgb*2.;
        c += textureLod(image,coord+offset,mip).rgb;
        c += textureLod(image,coord-offset,mip).rgb;
        c += textureLod(image,coord+vec2(offset.x,-offset.y),mip).rgb;
        c += textureLod(image,coord+vec2(-offset.x,offset.y),mip).rgb;
        vec2 radial=coord-.5;
        c *= (1.-.45*dot(radial,radial))/6.;
        gl_FragColor=vec4(c,1.);
        gl_FragDepth=z;
        #include <colorspace_fragment>
      }`,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), lens)
  screen.frustumCulled = false
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return (renderer, camera, focus, scale = 0.72) => {
    renderer.getDrawingBufferSize(size)
    const w = Math.ceil(size.x * scale),
      h = Math.ceil(size.y * scale)
    plate.setSize(w, h)
    const { uniforms } = lens
    uniforms.invDepth.value.set(focus / camera.near, focus / camera.far)
    uniforms.stepUV.value.set(1 / w, 1 / h)
    uniforms.aperture.value = h * 0.0051
    const mask = camera.layers.mask,
      bg = scene.background,
      clear = renderer.autoClear,
      target = renderer.getRenderTarget()
    try {
      camera.layers.set(1)
      renderer.setRenderTarget(plate)
      renderer.render(scene, camera)
      renderer.setRenderTarget(target)
      renderer.render(screen, flat)
      // The composite copied the world's depth, so nearby scenery still occludes the pilot.
      scene.background = null
      renderer.autoClear = false
      camera.layers.set(2)
      renderer.render(scene, camera)
    } finally {
      renderer.autoClear = clear
      scene.background = bg
      camera.layers.mask = mask
      renderer.setRenderTarget(target)
    }
  }
}
