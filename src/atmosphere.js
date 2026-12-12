// All three surfaces approach the same display colour along the same sightline.
// Fade out before the nearest mesh boundary, even at the edge of the airspace.
export const horizonDistance = 16800
export const waterFadeDistance = 11200
export const daylight = `
  uniform vec4 climate;
  uniform vec3 sunDir;
  vec3 skyLight(vec3 ray) {
    float sun=max(dot(ray,sunDir),0.);
    float h=.5*(ray.y+sqrt(ray.y*ray.y+.0016));
    float elevation=smoothstep(0.,2400.,abs(cameraPosition.y));
    vec3 horizon=mix(vec3(.874,.942,.986),vec3(1.,.88,.699),pow(sun,5.)*.64);
    horizon=mix(horizon,vec3(.57,.742,.867),smoothstep(0.,.42,-ray.y)*.72);
    vec3 sky=mix(horizon,vec3(.27,.693,.951),1.-exp(-h*6.6));
    sky=mix(sky,vec3(.034,.294,.674),smoothstep(.025,.73,h+elevation*.12));
    float glow=pow(sun,6.);
    vec3 morning=mix(vec3(1.,.752,.616),vec3(.337,.533,.826),smoothstep(.0,.54,h));
    morning+=vec3(.086,.143,.041)*glow;
    vec3 evening=mix(vec3(1.,.609,.333),vec3(.563,.397,.562),smoothstep(.0,.32,h));
    evening=mix(evening,vec3(.086,.172,.353),smoothstep(.17,.65,h));
    sky=mix(sky,morning,climate.x);
    sky=mix(sky,evening+.118*glow,climate.y);
    sky+=vec3(1.,.805,.49)*(.13*pow(sun,7.)+.18*pow(sun,74.)+.32*pow(sun,510.));
    float radius=length(ray-sunDir);
    sky=mix(sky,vec3(1.,.999,.928),1.-smoothstep(.019,.0215,radius));
    sky+=vec3(1.,.86,.56)*.14*exp(-18.*radius);
    return mix(sky,mix(vec3(.847,.873,.902),vec3(.38,.454,.541),smoothstep(0.,.55,h)),climate.z);
  }
`

export const mountainAir = `
  vec3 sight=ground-cameraPosition;
  float metres=length(sight);
  vec3 ray=sight/max(.001,metres);
  // Pockets of cool air stay in the valleys. Peaks above them retain contrast.
  float valley=(1.-smoothstep(190.,1050.,ground.y+drift*310.))*smoothstep(850.,4600.,metres);
  float path=max(0.,metres-180.)/6800.;
  float opticalDepth=path*(.44+.66*path+climate.z*.6)+valley*(.42+.56*climate.w);
  float opacity=1.-exp(-opticalDepth);
  float forward=pow(max(dot(ray,sunDir),0.),5.);
  vec3 mist=mix(vec3(.451,.662,.826),vec3(.794,.838,.871),forward);
  mist+=valley*vec3(.097,.084,.061);
  mist=mix(mist,vec3(.835,.67,.696)+forward*vec3(.14,.13,.048),climate.x);
  mist=mix(mist,vec3(.54,.428,.526)+forward*vec3(.416,.159,.021),climate.y);
  mist=mix(mist,vec3(.659,.715,.769),climate.z);
  vec3 surface=gl_FragColor.rgb;
  surface*=mix(vec3(1.),mix(vec3(.64,.708,.906),vec3(1.18,.862,.73),alpine.y),climate.x);
  surface*=mix(vec3(1.),mix(vec3(.52,.493,.665),vec3(1.16,.671,.403),alpine.y),climate.y);
  surface=mix(surface,vec3(dot(surface,vec3(.3,.6,.1)))*vec3(.657,.752,.864),climate.z*.69);
  gl_FragColor.rgb=surface;
  float fade=smoothstep(10800.,${horizonDistance}.0,metres);
  mist=mix(mist,skyLight(ray),smoothstep(3600.,${horizonDistance}.0,metres));
  if(cameraPosition.y<0.) mist=sRGBTransferEOTF(vec4(mist,1.)).rgb;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,mix(opacity,1.,fade));
`
