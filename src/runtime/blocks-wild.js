// "look": "wild": loud color, a big sky, a wide lens close to the floor, motion blur and captions one word at a time.
// For episodes where the world breaks: the rest of the file format is the same. "stick" and "toy" are filmed the same way.
const wild = () => !!HEROES[EPISODE?.look];
const WILD_SKY = { day: { top: '#2b7cee', low: '#a4dbff' }, sunset: { top: '#4a3fb0', low: '#ff9a5c' } };
const WILD_TINT = { grass_top: [.95, 1.02, .84], grass_side: [1.02, 1.04, .95], leaves: [.94, 1.06, .84], planks: [1.16, 1.06, .9], water: [.86, 1.06, 1.16], path_top: [1.1, 1.05, .9], bed: [1.2, .8, .8], hay_side: [1.12, 1.06, .7], hay_top: [1.12, 1.06, .7] };
// clouds are one flat sheet of big squares, like a second floor over the world
function wildClouds(group, color) {
  const cell = 5, at = []; for (let x = -26; x <= 26; x++) for (let z = -26; z <= 5; z++) if (hillNoise(x + 60, z + 60, 12, 5) * .7 + hillNoise(x + 90, z + 20, 5, 2.4) * .3 > .56) at.push([x * cell, z * cell]);
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(cell, 2.2, cell), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.12), fog: false }), at.length), o = new THREE.Object3D(); m.frustumCulled = false; at.forEach(([x, z], i) => { o.position.set(x, 31, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); group.add(m);
}
// how much is moving at this moment: a still picture needs one exposure, a fast one several, spread over the time the shutter is open
function wildSamples(S, lt) {
  const near = (s, d) => lt > s - .05 && lt < s + d, move = S.sh.camera?.move;
  if (S.events.some(e => (['collapse', 'explode', 'fall', 'float'].includes(e.do) && near(e.s, 2.4)) || (e.do === 'shake' && near(e.s, e.dur || .6)))) return 6;
  if ((move === 'whip' && lt < .4) || (move === 'zoom' && lt < .5)) return 8; if (move === 'follow') return 5;
  return Object.values(S.actors).some(q => q.acts.some(x => (x.do === 'smash' && near(x.s, .7)) || x.move && ['fling', 'run', 'fall', 'jump'].includes(x.do) && near(x.s, x.move + .3))) ? 5 : 1;
}
const SHUTTER = .7 / 30;
// the words go over the body or the ground, never over a face: one height for the whole shot, the first free one
function wildCaption(S, t0, d) {
  const faces = []; for (const q of [.1, .35, .6, .85]) { S.draw(d * q, q, t0 + d * q); taken = []; reserve(S, [], d * q); faces.push(...taken.filter(r => r.face)); }
  const hits = y => faces.filter(r => r.h > 60 && Math.abs(r.y - y * H) < r.h / 2 + 80 && Math.abs(r.x - 540) < r.w / 2 + 230).length; S.captionShift = ([.69, .74, .64, .78, .58].map((y, i) => [hits(y) + i * .01, y]).sort((a, b) => a[0] - b[0])[0][1] - .69) * H; taken = [];
}
