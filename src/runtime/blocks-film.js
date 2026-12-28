// The camera and the lab: depth of field, bloom, film response, color, grain. "look": "cinema" (default) or "game" (the plain picture).
const FILM_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LENS = `
  varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uSize; uniform float uNear, uFar, uFocusA, uFocusB, uBlur;
  float metres(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
  float coc(float d) { float far = smoothstep(uFocusB, uFocusB * 2.6 + 6.0, d), close = 1.0 - smoothstep(uFocusA * 0.45, uFocusA, d); return uBlur * max(far, close * 0.8); }
  void main() {
    float here = metres(vUv), r = coc(here); vec3 sum = texture2D(tColor, vUv).rgb; float total = 1.0;
    for (int i = 1; i < 56; i++) {
      float f = float(i), a = f * 2.39996, d = sqrt(f / 56.0) * uBlur; vec2 uv = vUv + vec2(cos(a), sin(a)) * d / uSize; float there = metres(uv), c = coc(there);
      if (there > here) c = min(c, r * 1.6); float w = smoothstep(d - 1.5, d + 1.5, c); vec3 s = texture2D(tColor, uv).rgb; w *= 1.0 + 1.2 * smoothstep(0.7, 2.0, max(s.r, max(s.g, s.b))); sum += s * w; total += w;
    }
    gl_FragColor = vec4(sum / total, 1.0);
  }`;
const LAB = `
  varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uSize; uniform float uTime, uExposure, uGrain, uContrast, uSat, uFaded; uniform vec3 uShadow, uLight; uniform float uEdge; uniform sampler2D tDepth; uniform float uInk, uNear, uFar, uFocusB;
  float inv(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (uFar + uNear - z * (uFar - uNear)) / (2.0 * uNear * uFar); }
  // a pen line where the surface folds or ends: on a flat face 1/distance changes evenly across the screen, so its second difference is zero
  float pen(vec2 uv, float w) { vec2 px = vec2(w) / uSize; float c = inv(uv), z = 1.0 / c, a = abs(inv(uv + vec2(px.x, 0.0)) + inv(uv - vec2(px.x, 0.0)) - 2.0 * c), b = abs(inv(uv + vec2(0.0, px.y)) + inv(uv - vec2(0.0, px.y)) - 2.0 * c); float bend = max(a, b) * z / (0.0004 * w); return smoothstep(0.28, 0.6, bend) * (1.0 - smoothstep(uFocusB * 1.3, uFocusB * 2.4 + 8.0, z)); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec2 c = vUv - 0.5; vec3 col = texture2D(tColor, vUv).rgb * uExposure; col *= 1.0 - uEdge * smoothstep(0.32, 0.95, length(c * vec2(0.86, 1.0)) * 1.25);
    float peak = max(col.r, max(col.g, col.b)); vec3 film = 1.0 - exp(-col * 1.12); float p2 = 1.0 - exp(-peak * 1.12); film = mix(film, col / max(peak, 1e-4) * p2, 0.55); // keep the hue of bright colors
    vec3 s = pow(clamp(film, 0.0, 1.0), vec3(1.0 / 2.2)); s = mix(s, s * s * (3.0 - 2.0 * s), uContrast); float l = dot(s, vec3(0.299, 0.587, 0.114));
    // a poor place loses its color, but not the gold, the red and the skin: whoever has something is still seen
    float hi = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b)), warm = smoothstep(0.0, 0.12, s.r - s.b) * smoothstep(-0.02, 0.1, s.r - s.g + 0.09) * smoothstep(0.16, 0.5, (hi - lo) / max(hi, 0.02));
    s = mix(vec3(l), s, uSat * (1.0 - uFaded * (1.0 - 0.85 * warm))); s *= mix(uShadow, uLight, smoothstep(0.12, 0.8, l)); s += (hash(vUv * uSize + fract(uTime) * 91.7) - 0.5) * uGrain * (1.0 - 0.6 * l);
    if (uInk > 0.0) { float line = max(pen(vUv, 2.2), 0.75 * pen(vUv, 1.1)); s = mix(s, vec3(0.105, 0.082, 0.155), line * uInk); }
    gl_FragColor = vec4(clamp(s, 0.0, 1.0), 1.0);
  }`;
const GRADES = { day: { shadow: [.93, .98, 1.08], light: [1.03, 1.0, .95], exposure: 1.42 }, sunset: { shadow: [.9, .92, 1.12], light: [1.1, .99, .88], exposure: 1.42 }, night: { shadow: [.82, .93, 1.22], light: [1.05, 1.0, .94], exposure: 2.0, sat: .8 }, storm: { shadow: [.9, .98, 1.08], light: [.97, 1, 1.02], exposure: 1.55 }, cave: { shadow: [.86, .95, 1.14], light: [1.08, 1.0, .9], exposure: 1.85 }, ember: { shadow: [1.08, .9, .92], light: [1.08, .98, .86], exposure: 1.5 }, moon: { shadow: [.9, .96, 1.1], light: [1.02, 1.01, .99], exposure: 1.35 } };
class Film {
  constructor(r) {
    this.gain = 1; const rt = o => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, ...o }); this.r = r; this.a = rt({ samples: 4 }); this.a.depthTexture = new THREE.DepthTexture(W, H); this.b = rt({ depthBuffer: false });
    const size = new THREE.Vector2(W, H), mat = (frag, u) => new THREE.ShaderMaterial({ vertexShader: FILM_VERT, fragmentShader: frag, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false });
    this.lens = mat(LENS, { tColor: this.a.texture, tDepth: this.a.depthTexture, uSize: size, uNear: .1, uFar: 260, uFocusA: 5, uFocusB: 9, uBlur: 8 }); this.lab = mat(LAB, { tDepth: this.a.depthTexture, uInk: drawn() && !stick() ? .92 : 0, uNear: .1, uFar: 260, uFocusB: 9, tColor: this.b.texture, uSize: size, uTime: 0, uExposure: 1.5, uGrain: .035, uContrast: .34, uSat: 1.04, uFaded: 0, uEdge: .55, uShadow: new THREE.Vector3(1, 1, 1), uLight: new THREE.Vector3(1, 1, 1) });
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .4, .62, 1.25); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lens); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // like a camera with automatic exposure, set once per shot: three looks at the shot, then a gain that puts the picture at the brightness of its hour
  meter(look, sky) {
    if (wild()) { this.gain = 1; return; } // loud on purpose, and the same light in every shot
    const c = (this.small ||= Object.assign(document.createElement('canvas'), { width: 54, height: 96 }).getContext('2d', { willReadFrequently: true })), want = { night: .36, cave: .34, ember: .36, moon: .42, storm: .42 }[sky] || (wild() ? .56 : .47); this.gain = 1;
    for (let k = 0; k < 2; k++) {
      let sum = 0, n = 0, burnt = 0; for (const q of [.25, .6, .92]) { look(q); c.drawImage(this.r.domElement, 0, 0, 54, 96); const d = c.getImageData(0, 0, 54, 96).data; for (let y = 8; y < 78; y++) for (let x = 3; x < 51; x++) { const i = (y * 54 + x) * 4, l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255; sum += l; n++; if (l > .92) burnt++; } }
      const mean = sum / n, share = burnt / n; let to = Math.pow(want / Math.max(.03, mean), 1.5); if (share > .05) to = Math.min(to, 1 - Math.min(.35, share)); if (Math.abs(to - 1) < .1) break; this.gain = Math.max(.5, Math.min(2.6, this.gain * Math.max(.6, Math.min(1.9, to))));
    }
  }
  pass(mat, to) { this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  shoot(scene, cam, { sky, near, far, blur, T, faded = 0 }) {
    const g = GRADES[sky] || GRADES.day, l = this.lens.uniforms, u = this.lab.uniforms; l.uNear.value = cam.near; l.uFar.value = cam.far; l.uFocusA.value = near; l.uFocusB.value = far; l.uBlur.value = blur; u.uNear.value = cam.near; u.uFar.value = cam.far; u.uFocusB.value = far; if (drawn()) { u.uGrain.value = .012; u.uContrast.value = .2; } u.uTime.value = T; u.uFaded.value = faded; u.uExposure.value = g.exposure * this.gain; u.uSat.value = (g.sat || 1.03) * (drawn() ? 1.14 : 1); u.uShadow.value.set(...g.shadow); u.uLight.value.set(...g.light);
    if (wild()) { if (toy()) this.bloom.threshold = 2.2; /* a white floor or roof in the sun is white, not a lamp: only lamps, lava and fire glow */ this.bloom.strength = toy() ? .16 : stick() ? .32 : .4; u.uGrain.value = 0; u.uEdge.value = .1; u.uContrast.value = .4; u.uSat.value = 1.16; u.uLight.value.set(1.02, 1.01, 1); const deep = stick(), from = deep ? this.b : this.a; if (deep) { u.uEdge.value = .5; l.uBlur.value = blur * .55; } // the painted place is soft behind the ink
      u.tColor.value = from.texture; this.r.setRenderTarget(this.a); this.r.render(scene, cam); if (deep) this.pass(this.lens, this.b); this.bloom.render(this.r, null, from, 0, false); return this.pass(this.lab, null); }
    this.r.setRenderTarget(this.a); this.r.render(scene, cam); this.pass(this.lens, this.b); this.bloom.render(this.r, null, this.b, 0, false); this.pass(this.lab, null);
  }
}
// wind in the plants and the leaves, light on the water: small changes to three's own materials
const WIND = { value: 0 }, SKYLIGHT = { value: null };
function windy(m, leaf) { m.onBeforeCompile = s => { s.uniforms.uWind = WIND; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>\n  { float k = ${leaf ? '0.035' : 'uv.y * 0.11'}; transformed.x += sin(uWind * 1.7 + position.x * 0.9 + position.z * 0.6) * k; transformed.z += cos(uWind * 1.3 + position.z * 0.8 + position.y) * k; }`); }; m.customProgramCacheKey = () => (leaf ? 'leaf' : 'plant'); return m; }
// the sun sparkles on the surface of the water, never on its sides, and whoever is in the water is seen through them
function wet(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uWind = WIND; s.uniforms.uSky = SKYLIGHT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWind; uniform vec3 uSky; varying vec3 vAt;').replace('#include <opaque_fragment>', `{
      vec2 p = vAt.xz; float a = sin(p.x * 2.1 + uWind * 1.4) + sin(p.y * 2.7 - uWind * 1.1) + sin((p.x + p.y) * 1.6 + uWind * 1.9); float up = smoothstep(0.45, 0.9, abs(normalize(cross(dFdx(vAt), dFdy(vAt))).y)), edge = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))))), 0.0, 1.0), 2.0);
      outgoingLight = mix(outgoingLight, uSky, 0.05 + 0.5 * edge); float glint = smoothstep(2.35, 2.9, a) * up; outgoingLight += vec3(1.5, 1.45, 1.3) * glint * (0.35 + edge); diffuseColor.a = mix(diffuseColor.a * mix(0.72, 1.0, up), 0.96, edge); }\n#include <opaque_fragment>`);
  }; return m;
}
