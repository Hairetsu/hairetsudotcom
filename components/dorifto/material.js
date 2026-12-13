import * as T from 'three'
import { asset } from './assets.js'
export function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export async function textures(theme) {
  const loader = new T.TextureLoader()
  const names = [theme + '.webp', 'forest.webp', 'cliff.jpg', 'aggregate.jpg', 'asphalt.jpg']
  const all = await Promise.all(names.map((name) => loader.loadAsync(asset(name))))
  for (const [i, map] of all.entries()) {
    if (i > 1) map.wrapS = map.wrapT = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = i > 1 ? 8 : 2
  }
  return { theme, sky: all[0], forest: all[1], cliff: all[2], aggregate: all[3], asphalt: all[4] }
}

// Layer the old rubber lines, paint and reflected sky on top of two scans.
// `widen` is the extra road half-width; UVs are true meters, and the paint
// pattern is remapped so lanes stretch and edge lines stay at the real edge.
export function roadMaterial(tex, widen = 0) {
  const road = new T.MeshLambertMaterial({ map: tex.asphalt, vertexColors: true })
  road.onBeforeCompile = (shader) => {
    shader.uniforms.stone = { value: tex.aggregate }
    shader.vertexShader =
      'varying vec3 world;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n world = position;',
      )
    shader.fragmentShader = 'uniform sampler2D stone; varying vec3 world;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec2 st = vMapUv;
      vec2 uv = st*.117;
      vec3 detail=texture2D(map,uv).rgb;
      vec3 g=texture2D(stone,uv.yx*1.79).rgb;
      float cloud=texture2D(stone,uv*.62).r;
      float W=${widen.toFixed(2)};
      float xr=abs(st.x);
      float xs=xr>5.+W ? xr-W : xr*5./(5.+W);
      float x=xs+.02*(detail.g-.1);
      float noise=clamp(4.*g.g+.7*detail.r,.04,1.);
      float wear=clamp(.55+3.*(detail.g-.13)+1.5*(g.r-.2),.08,1.);
      float lane = abs(x-2.48);
      float grooves=smoothstep(0.,.74,abs(lane-.91));
      float band = .73+.22*grooves+smoothstep(4.5,5.6,x)*.25;
      vec3 base=mix(detail*vec3(.45,.49,.55),g*vec3(.31,.34,.41),.33)*band*(.61+1.9*cloud);
      float edge=1.-smoothstep(.086,.099,abs(x-5.18));
      float stripe=1.-smoothstep(.069,.076,abs(x-.118));
      vec3 paint = vec3(1.0,.45,.032)*stripe+vec3(1.,.95,.82)*edge;
      base=base*vec3(.61,.73,.88)+paint*wear;
      base*=mix(1.,.54,smoothstep(5.36,6.3,x));
      diffuseColor.rgb=base;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 look=normalize(world-cameraPosition);
      float sparkle=pow(max(0.,dot(normalize(vec3(look.x,0.,look.z)),normalize(vec3(.61,0.,-1.)))),18.);
      float grazing=pow(1.-abs(look.y),4.);
      float shade=clamp(reflectedLight.directDiffuse.r/(.001+base.r),.0,1.);
      outgoingLight+=vec3(${tex.theme === 'fuji' ? '1.,.53,.23' : tex.theme === 'night' ? '.04,.07,.22' : '.71,.83,1.'})*sparkle*grazing*(.12+shade*.54)*noise*noise;
      outgoingLight+=vec3(.06,.075,.1)*grazing*noise*.62;
      #include <opaque_fragment>
    `,
      )
  }
  return road
}

// A cylindrical projection keeps the horizon level through a full turn.
// Repeat the outer ridges on the far side without duplicating the sun.
export function createSky(tex) {
  const material = new T.ShaderMaterial({
    uniforms: { map: { value: tex.sky } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 dir;uniform sampler2D map;
      void main(){
        vec3 v=normalize(dir);
        float a=atan(v.x,-v.z);
        float x=a/2.03+.397;
        float y=asin(v.y)/.885+${tex.theme === 'coast' ? '.307' : tex.theme === 'night' ? '.339' : '.355'};
        float u=abs(mod(x+1.,2.)-1.);
        if(x>1.)u=max(.735,u);
        if(x<0.)u=min(.295,u);
        vec3 sky=texture2D(map,vec2(u,y)).rgb;
        if(x>1.24 || x<-.26){
          float other=.12+.12*sin(a*5.);
          sky=mix(sky,texture2D(map,vec2(other,y)).rgb,smoothstep(.755,1.,abs(x-.5)));
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(390, 40, 24), material)
  mesh.renderOrder = -5
  mesh.frustumCulled = false
  return mesh
}
