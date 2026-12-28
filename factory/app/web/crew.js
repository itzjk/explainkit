// The nine agents and their two machines: who they are, and the small portrait of each one. The nine are people in one photograph,
// media/crew.webp; people.js has the outline of each of them and stage.js puts the light on the one who works.

// face: the middle and the width of the piece of the photograph that makes the portrait, in its own pixels
export const STATIONS = [
  { id: 'scout', name: 'Scout', does: 'Looking for the surprise in your idea', face: [122, 212, 262] },
  { id: 'checker', name: 'Checker', does: 'Checking what is true', face: [262, 212, 226] },
  { id: 'opener', name: 'Opener', does: 'Trying ten first lines', face: [412, 212, 276] },
  { id: 'stranger', name: 'Stranger', does: 'Would I stop scrolling for this?', face: [566, 236, 252] },
  { id: 'writer', name: 'Writer', does: 'Writing the story', face: [950, 216, 218] },
  { id: 'editor', name: 'Editor', does: 'Cutting the boring parts', face: [1116, 204, 268] },
  { id: 'builder', name: 'Builder', does: 'Building the place', face: [1264, 152, 236] },
  { id: 'director', name: 'Director', does: 'Choosing where the camera goes', face: [761, 170, 262] },
  { id: 'reviewer', name: 'Reviewer', does: 'Watching it, looking for mistakes', face: [1430, 262, 296] },
  { id: 'voice', name: 'Voice', does: 'Reading it out loud', machine: true },
  { id: 'render', name: 'Camera', does: 'Drawing every picture', machine: true },
];
export const AGENTS = STATIONS.filter(s => !s.machine);
export const station = id => STATIONS.find(s => s.id === id) || STATIONS[0];

// the two machines are not people: a line drawing, like every other sign of the page
const MACHINES = {
  voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M8.500 21h7"/>',
  render: '<rect x="3" y="7.500" width="12.500" height="10" rx="2.500"/><path d="M15.500 11.200l5.500-3v8.600l-5.500-3"/>',
};
const portrait = (id, kind) => {
  if (MACHINES[id]) return `<i class="face is-machine${kind}" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${MACHINES[id]}</svg></i>`;
  const [x, y, w] = station(id).face; return `<i class="face${kind}" style="--fx:${x};--fy:${y};--fw:${w}" aria-hidden="true"></i>`;
};
export const head = id => portrait(id, ''); // round, for the list of what was said
export const figure = id => portrait(id, ' is-tall'); // it fills a card, for a video that is not ready
