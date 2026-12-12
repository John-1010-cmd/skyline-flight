import * as T from 'three'
import { downwash } from './downwash.js'
import { half, heightAt } from './terrain.js'
import { clamp } from './flight.js'
import { daylight, waterFadeDistance } from './atmosphere.js'
import { levels } from './performance.js'

export const waterExtent = 22000

// Project the real landscape into the water. The matrix follows the last
// reflection pass, so intervening frames can still sample world-locked detail.
function mirrorPass(scene, plane, uniforms) {
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(704, 396)
  const waterline = new T.Plane()
  const normal = new T.Vector3(0, 1, 0),
    toward = new T.Vector3()
  const previous = new T.Quaternion(),
    clip = new T.Vector4(),
    farCorner = new T.Vector4()
  let budget = 0,
    last = -Infinity,
    aspect = 0,
    fov = 0
  uniforms.reflection.value = target.texture
  mirror.layers.set(1)
  return (renderer, camera, time, quality = levels.high) => {
    toward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    if (toward.y > 0.86 || camera.position.y > 2750) return
    const changed =
      aspect !== camera.aspect || fov !== camera.getEffectiveFOV() || budget !== quality.reflection
    if (
      !changed &&
      time - last < quality.interval &&
      camera.quaternion.angleTo(previous) < 0.068 &&
      Math.hypot(
        mirror.position.x - camera.position.x,
        mirror.position.z - camera.position.z,
        mirror.position.y + camera.position.y,
      ) < 8
    )
      return
    if (changed) {
      aspect = camera.aspect
      fov = camera.getEffectiveFOV()
      budget = quality.reflection
      const width = Math.round(Math.min(768, Math.sqrt(budget * aspect)))
      target.setSize(width, Math.min(768, Math.round(width / aspect)))
    }
    last = time
    previous.copy(camera.quaternion)
    mirror.position.copy(camera.position).reflect(normal)
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal)
    mirror.lookAt(toward.reflect(normal).add(mirror.position))
    mirror.updateMatrixWorld()
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    uniforms.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    // Oblique near plane clips everything under the lake, including the
    // submerged parts of the island meshes viewed from below.
    waterline.set(normal, 0).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(...waterline.normal.toArray(), waterline.constant)
    farCorner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse)
    if (clip.dot(farCorner) < 0.001) return
    clip.multiplyScalar(2 / clip.dot(farCorner))
    const projection = mirror.projectionMatrix.elements
    projection[2] = clip.x
    projection[6] = clip.y
    projection[10] = clip.z + 1
    projection[14] = clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    const saved = renderer.getRenderTarget()
    plane.visible = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(saved)
    plane.visible = true
  }
}

export function lake(scene, detail, light) {
  const size = 768
  const field = new Uint8Array(size * size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (((i + 0.5) * 2) / size - 1) * half,
        z = (((j + 0.5) * 2) / size - 1) * half
      field[j * size + i] = clamp(128 + heightAt(x, z) * 1.48, 0, 255)
    }
  const bed = new T.DataTexture(field, size, size, T.RedFormat)
  bed.minFilter = bed.magFilter = T.LinearFilter
  bed.needsUpdate = true
  const wake = downwash()
  const uniforms = {
    ...light,
    ...wake.uniforms,
    bed: { value: bed },
    detail: { value: detail },
    time: { value: 0 },
    reflection: { value: null },
    mirrorVP: { value: new T.Matrix4() },
    extent: { value: half },
  }
  const plane = new T.Mesh(
    new T.PlaneGeometry(2 * waterExtent, 2 * waterExtent),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
      uniform mat4 mirrorVP;
      varying vec3 world;
      varying vec4 projected;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        projected=mirrorVP*p;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 world;
      varying vec4 projected;
      uniform float time,extent,waveSpan,disturbed;
      uniform sampler2D surge;
      uniform vec4 pulses[7];
      uniform vec4 flow[7];
      uniform vec2 waveOrigin;
      uniform sampler2D reflection,bed,detail;
      ${daylight}
      float noise(vec2 p){return texture2D(detail,p).r;}
      float square(float x){return x*x;}
      void main(){
        vec3 ray=world-cameraPosition;
        float distance=length(ray);
        ray/=distance;
        vec2 s=world.xz;
        vec2 f=vec2(time*.00062,-time*.00167);
        float coarse=noise(s*vec2(.00016,.00053)+.45*f);
        float mid=noise(s*vec2(.00042,.0014)-f);
        float small=noise(s*vec2(.0011,.0036)+f*1.42);
        float fine=noise(s*vec2(.0021,.0083)-f*3.);
        float ripples=coarse*.24+mid*.34+small*.26+fine*.16;
        vec2 waves=vec2((coarse-.5)*.4+(small-.5)*.6,ripples-.5);
        waves.y+=.035*sin(s.y*.69+time*2.7+coarse*23.);
        vec2 gravity=vec2(0.);
        float turbulence=0.,displacement=0.,ridges=0.,troughs=0.;
        vec2 local=(s-waveOrigin)/waveSpan;
        if(disturbed>.001 && all(lessThan(abs(local-.5),vec2(.495)))){
          vec2 capillary=vec2(noise(s*vec2(.018,.029)+4.*f),noise(s*vec2(.036,.047)-4.*f));
          vec2 bend=(capillary-.5)*.18+(vec2(mid,small)-.5)*.39;
          vec4 surgeField=texture2D(surge,local+bend/waveSpan);
          float fade=disturbed*(1.-smoothstep(.35,.49,max(abs(local.x-.5),abs(local.y-.5))));
          gravity=(surgeField.rg-vec2(.50196))*fade*(.9+.23*capillary.x);
          displacement=(surgeField.b-.5)*fade;
          turbulence=surgeField.a*fade*(.65+.65*capillary.y);
          // Travelling crests overlap the long V-shaped disturbance. Their
          // centres, strength and starting time survive turns and climbs.
          for(int i=0;i<7;i++){
            vec4 pulse=pulses[i];
            float age=time-pulse.z;
            if(pulse.w<.001 || age>=1.19 || age<0.)continue;
            vec4 stream=flow[i];
            float moving=smoothstep(3.,31.,stream.z);
            vec2 v=s-pulse.xy+bend;
            float longitudinal=dot(v,stream.xy);
            float across=dot(v,vec2(-stream.y,stream.x));
            v-=.26*moving*longitudinal*stream.xy;
            float radius=length(v);
            float front=2.09+3.26*pulse.w+age*(8.+4.6*pulse.w);
            float band=radius-front;
            float envelope=1.-smoothstep(.32,2.35+1.85*pulse.w,abs(band+.58));
            float energy=fade*envelope*sqrt(pulse.w)*(1.-smoothstep(.09,1.19,age))
              *smoothstep(0.,.072,age)*smoothstep(.18,1.3,radius);
            // The downwash at speed opens into two broken, scalloped trains.
            // The lower wing drives the stronger side. At rest full rings spread out.
            float flank=smoothstep(.26,.96,abs(across)/max(radius,.01));
            float side=1.+.48*stream.w*sign(across);
            energy*=mix(1.,(.105+.895*flank)*side,moving)*(.48+.86*capillary.y);
            float phase=band*(4.62-1.24*pulse.w)+small*.92+mid*1.5;
            float crest=cos(phase);
            ridges+=energy*smoothstep(.52,1.,crest);
            troughs+=energy*smoothstep(.05,1.,-crest);
            gravity+=energy*.097*sin(phase)*v/max(.01,radius);
          }
          waves+=gravity*2.48;
        }
        float depth=.5-texture2D(bed,s/(extent*2.)+.5).r;
        if(max(abs(s.x),abs(s.y))>extent-8.)depth=.4;
        depth+=.028*(small-.5);
        float shelf=1.-smoothstep(-.06,.315,depth);
        float slope=clamp(-ray.y,0.,1.);
        float fresnel=pow(1.-slope,3.);
        float patches=.67*noise(s*.000026)+.33*noise(s*.000069+.07*f);
        vec3 lake=mix(vec3(.021,.251,.432),vec3(.009,.56,.657),patches);
        lake=mix(lake,vec3(.065,.774,.755),shelf*.9);
        lake+=vec3(.14,.123,.071)*square(shelf);
        vec2 screen=.5+.5*projected.xy/projected.w;
        vec2 uv=screen+waves*vec2(.016,.038)*(.45+min(1.,300./distance));
        vec3 reflected=pow(max(vec3(.0001),texture2D(reflection,clamp(uv,.002,.998)).rgb),vec3(.4545));
        reflected*=vec3(.79,.92,1.);
        float fade=smoothstep(.00,.08,min(min(screen.x,screen.y),min(1.-screen.x,1.-screen.y)));
        lake=mix(lake,reflected,(.17+.51*fresnel)*(1.-shelf*.65)*fade);
        lake+=vec3(.025,.107,.139)*waves.y;
        // Sunlight, broken by long swells and the short capillary ripples.
        vec3 n=normalize(vec3(waves.x*.27,1.,waves.y*.47));
        vec3 r=reflect(ray,n);
        float shine=max(0.,dot(r,sunDir));
        float glint=pow(shine,125.);
        float streak=smoothstep(.68,.85,mid*.22+fine*.37+small*.41+glint*.13);
        lake+=vec3(1.,.954,.765)*(.095*pow(shine,14.)+glint*.28+pow(shine,680.)*.81);
        lake+=vec3(.85,.97,1.)*streak*(.23+.57*glint);
        // A soft strip of shadow below the bridge deck and around both piers.
        float deck=(1.-smoothstep(8.,24.,abs(s.y+1440.)))*(1.-smoothstep(320.,445.,abs(s.x-38.)));
        float pier=1.-smoothstep(.4,1.5,length(vec2((abs(s.x)-227.)/16.,(s.y+1410.)/32.)));
        lake*=1.-.25*deck-.2*pier;
        float crest=abs(sin(depth*71.+time*1.47+mid*.91));
        float foam=1.-smoothstep(.002,.033,abs(depth-.003+waves.y*.04));
        foam+=(1.-smoothstep(.04,.31,crest))*(1.-smoothstep(.00,.112,depth))*.59;
        lake=mix(lake,vec3(.81,1.,.972),clamp(foam*(.59+small*.37),0.,.93));
        float lip=smoothstep(.06,.39,displacement+.62*gravity.x-.3*gravity.y);
        float spray=smoothstep(.21,.73,turbulence)*(.48+.52*fine);
        lake=mix(lake,vec3(.028,.39,.55),smoothstep(.04,.39,-displacement)*.72);
        lake*=1.-.195*min(1.,troughs);
        lake=mix(lake,vec3(.72,.976,1.),clamp(.43*lip+.38*spray+ridges*(.32+.36*fine),0.,.86));
        lake+=vec3(.051,.113,.115)*turbulence;
        lake*=mix(vec3(1.),vec3(.874,.751,.893),climate.x);
        lake*=mix(vec3(1.),vec3(.812,.506,.683),climate.y);
        lake+=vec3(.943,.426,.103)*(climate.y+.51*climate.x)*pow(shine,42.)*(.68+waves.y);
        lake=mix(lake,vec3(.269,.386,.458)+.34*waves.y,climate.z*.58);
        vec3 haze=mix(vec3(.677,.831,.921),skyLight(ray),smoothstep(3300.,${waterFadeDistance}.0,distance));
        lake=mix(lake,haze,smoothstep(850.,6850.,distance));
        gl_FragColor=sRGBTransferEOTF(vec4(lake,1.));
        #include <colorspace_fragment>
      }`,
    }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.renderOrder = 2
  scene.add(plane)
  const reflect = mirrorPass(scene, plane, uniforms)
  return (renderer, camera, t, p, flying, quality) => {
    uniforms.time.value = t
    wake.update(p, t, flying)
    reflect(renderer, camera, t, quality)
  }
}
