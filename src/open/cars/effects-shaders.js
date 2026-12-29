// GLSL for effects.js. Particles are moved on the GPU from their birth data, so the CPU only writes when one is born.
const head = `
  uniform float uTime;
  #include <common>
  #include <fog_pars_vertex>`
const tail = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>`

export const skidVertex = `${head}
  attribute vec2 aMark; // strength, birth
  attribute float aSide;
  varying float vStrength, vSide;
  uniform float uLife;
  void main() {
    float age = (uTime - aMark.y) / uLife;
    vStrength = aMark.x * (1. - smoothstep(.55, 1., age)) * step(age, 1.); vSide = aSide;
    vec4 mvPosition = viewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`
export const skidFragment = `
  varying float vStrength, vSide;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // Rubber lies thickest near the shoulders of the tyre; the edges are soft.
    float across = abs(vSide), rubber = smoothstep(1., .72, across) * (.74 + .26 * smoothstep(.15, .65, across));
    gl_FragColor = vec4(.012, .012, .014, vStrength * rubber);
    if (gl_FragColor.a < .004) discard;
    ${tail}
  }`

export const puffVertex = `${head}
  attribute vec4 aBorn; // position, birth
  attribute vec4 aMove; // velocity, life
  attribute vec4 aLook; // first size, last size, opacity, seed
  attribute vec3 aTint;
  varying vec2 vUv, vPlain;
  varying vec4 vColor;
  varying float vHigh;
  void main() {
    float t = uTime - aBorn.w, age = t / aMove.w;
    if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float size = mix(aLook.x, aLook.y, pow(age, .55)), drag = 2.2;
    vec3 center = aBorn.xyz + aMove.xyz * (1. - exp(-drag * t)) / drag;
    center.y += size * .3 + age * age * .5;
    float turn = aLook.w * 6.283 + (aLook.w - .5) * t * .9, c = cos(turn), s = sin(turn);
    vPlain = position.xy; vUv = mat2(c, s, -s, c) * position.xy * .5 + .5;
    vec4 mvPosition = viewMatrix * vec4(center, 1.);
    mvPosition.xy += position.xy * size * .5;
    // Height of this corner above the ground it came from: hides the hard line where the sprite meets the road.
    vHigh = (center.y - aBorn.y + position.y * size * .5 * viewMatrix[1][1]) / max(.2, size * .3);
    // Close to the camera the puff thins out instead of filling the screen.
    float close = smoothstep(.6, 3.2, -mvPosition.z);
    vColor = vec4(aTint, aLook.z * smoothstep(0., .025, age) * pow(1. - age, 1.5) * close);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`
export const puffFragment = `
  uniform sampler2D uPuff;
  uniform float uLight;
  varying vec2 vUv, vPlain;
  varying vec4 vColor;
  varying float vHigh;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float cloud = texture2D(uPuff, vUv).r, alpha = vColor.a * cloud * smoothstep(-.1, 1., vHigh);
    if (alpha < .003) discard;
    // Lit from above: brighter crown, darker belly.
    float light = uLight * (.8 + .22 * vPlain.y + .16 * cloud);
    gl_FragColor = vec4(vColor.rgb * light, alpha);
    ${tail}
  }`

export const glowVertex = `${head}
  attribute vec4 aBorn; // position, birth
  attribute vec4 aMove; // velocity, life
  attribute vec4 aLook; // sparks: width, stretch (seconds of travel), gravity, ground height. flames: width, length, -1, heading
  attribute vec3 aTint;
  varying vec2 vPlain;
  varying vec3 vColor;
  void main() {
    float t = uTime - aBorn.w, age = t / aMove.w;
    if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 center = aBorn.xyz + aMove.xyz * t, speed = aMove.xyz;
    float pull = max(0., aLook.z);
    center.y -= .5 * pull * t * t; speed.y -= pull * t;
    if (aLook.z > 0. && center.y < aLook.w) { center.y = aLook.w + (aLook.w - center.y) * .35; speed.y *= -.35; } // Sparks bounce.
    vec4 mvPosition = viewMatrix * vec4(center, 1.);
    bool flame = aLook.z < 0.;
    vec3 flow = mat3(viewMatrix) * (flame ? vec3(sin(aLook.w), 0., -cos(aLook.w)) : speed);
    float fast = length(flow.xy);
    vec2 along = fast > .01 ? flow.xy / fast : vec2(0., 1.);
    float reach = max(aLook.x, aLook.y * fast);
    mvPosition.xy += along * position.y * reach + vec2(along.y, -along.x) * position.x * aLook.x;
    vPlain = position.xy; vColor = aTint * (1. - age * age);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`
export const glowFragment = `
  varying vec2 vPlain;
  varying vec3 vColor;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float d = length(vPlain), core = smoothstep(1., 0., d);
    gl_FragColor = vec4(vColor * (core * core + pow(core, 6.) * 2.), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
