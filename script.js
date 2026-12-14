// Almost Purrfect
// all positions are in % so the room scales properly

const scene = document.getElementById('scene');
const instructionEl = document.getElementById('instruction');
const hintEl = document.getElementById('hint');
const endingEl = document.getElementById('ending');
const dropTarget = document.getElementById('dropTarget');
const mochiImg = document.querySelector('#mochi img');
const mochiBox = document.getElementById('mochi');
const announcer = document.getElementById('announcer');
const againBtn = document.getElementById('again');

// names used in the aria-labels
const LABELS = {
  picture: 'Picture frame',
  vase: 'Flower vase',
  books: 'Books',
  rug: 'Rug'
};

// each object: where it belongs, its 2 images, and how far it moves when knocked
const OBJECTS = {
  picture: {
    anchor: 'top',
    home: { left: 25.5, v: 23 },
    neat: 'assets/picture_straight.png',
    messy: 'assets/picture_crooked.png',
    offset: { left: -3.5, v: 2.5 }
  },
  vase: {
    anchor: 'bottom',
    home: { left: 90, v: 48.2 },
    neat: 'assets/vase_upright.png',
    messy: 'assets/vase_tipped.png',
    offset: { left: -4, v: -0.5 }
  },
  books: {
    anchor: 'bottom',
    home: { left: 1, v: 62.9 },          // on the shelf
    neat: 'assets/books_neat.png',
    messy: 'assets/books_scattered.png',
    offset: { left: 3.6, v: -60.75 }     // falls to the floor
  },
  rug: {
    anchor: 'bottom',
    home: { left: 36, v: -5 },
    neat: 'assets/rug_neat.png',
    messy: 'assets/rug_messy.png',
    offset: { left: 6, v: 2 }
  }
};

// mochi's poses - each needs its own width so she stays the same size
const POSES = {
  sleeping: { src: 'assets/mochi_sleeping.png', width: 15, alt: 'Mochi, curled up asleep' },
  sitting: { src: 'assets/mochi_sitting.png', width: 11.5, alt: 'Mochi, sitting up and watching' },
  happy: { src: 'assets/mochi_happy.png', width: 13.5, alt: 'Mochi, pleased' },
  grumpy: { src: 'assets/mochi_grumpy.png', width: 15.5, alt: 'Mochi, thoroughly unimpressed' }
};

// shown when the spiral starts
const SPIRAL_LINE = 'Oh come on — now the rug as well.';

// these are the player thinking, not instructions
// don't say "one more thing" here, it's never actually one more thing
const CHAOS_LINES = [
  'Why won’t anything stay in place?',
  'I only touched one thing.',
  'That was better before I touched it.',
  'This was tidy. I watched it be tidy.'
];

const INACTIVITY_MS = 3000;    // stop for this long and the ending happens
const SETTLE_AFTER_MS = 900;   // room starts calming down before that, so you notice
const HINT_AFTER_MS = 12000;   // backup timer for the hint
const MAX_MISSES = 5;          // too many misses and it just ends

let state = 1;
let tidy = {};          // picture: true/false etc
let chaosFixes = 0;     // fixes during state 4
let misses = 0;         // missed attempts during state 4
let idleTimer = null;
let hintTimer = null;
let settleTimer = null;
let drag = null;        // what's being dragged right now

// ----- drawing -----

// puts one object on screen with the right image
function place(name, pos, isTidy) {
  const data = OBJECTS[name];
  const el = document.getElementById(name);

  el.style.left = pos.left + '%';
  if (data.anchor === 'top') {
    el.style.top = pos.v + '%';
    el.style.bottom = '';
  } else {
    el.style.bottom = pos.v + '%';
    el.style.top = '';
  }

  el.querySelector('img').src = isTidy ? data.neat : data.messy;
  el.setAttribute('aria-label', isTidy
    ? LABELS[name] + ', in place.'
    : LABELS[name] + ', out of place. Tap it or press Enter to put it back.');

  el.dataset.left = pos.left;
  el.dataset.v = pos.v;
}

function currentPos(name) {
  const el = document.getElementById(name);
  return { left: parseFloat(el.dataset.left), v: parseFloat(el.dataset.v) };
}

function playOnce(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;   // forces the animation to restart
  el.classList.add(className);
}

function setPose(pose) {
  mochiImg.src = POSES[pose].src;
  mochiImg.alt = POSES[pose].alt;
  mochiBox.style.width = POSES[pose].width + '%';
}

// for screen readers only
function announce(text) {
  announcer.textContent = text;
}

// thought = the player's own lines, shown in italics so they look different
// from the actual instructions
function say(text, shaky, thought) {
  instructionEl.textContent = text;
  instructionEl.classList.toggle('thought', !!thought);
  if (shaky) playOnce(instructionEl, 'jitter');
}

// ----- fixing and breaking -----

function putBack(name) {
  tidy[name] = true;
  place(name, OBJECTS[name].home, true);
  playOnce(document.getElementById(name), 'snap');
}

function knockOver(name) {
  const data = OBJECTS[name];
  tidy[name] = false;
  place(name, {
    left: data.home.left + data.offset.left,
    v: data.home.v + data.offset.v
  }, false);
  playOnce(document.getElementById(name), 'knock');
}

// knocks over things that are still tidy, returns which ones so i can name them
function knockOverSome(count, except) {
  const candidates = Object.keys(OBJECTS).filter(n => n !== except && tidy[n]);
  const hit = [];
  for (let i = 0; i < count && candidates.length > 0; i++) {
    const pick = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0];
    knockOver(pick);
    hit.push(pick);
  }
  return hit;
}

// turns [rug, vase] into "the rug and the vase"
function listNames(names) {
  const words = names.map(n => 'the ' + LABELS[n].toLowerCase());
  if (words.length === 1) return words[0];
  return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
}

// ----- the 5 states -----

function onFixed(name) {
  putBack(name);
  setPose('happy');   // looks fixed for a second
  announce(LABELS[name] + ' is back in place.');

  if (state === 1) {
    state = 2;
    setTimeout(() => {
      setPose('sitting');
      knockOver('vase');
      say('Oops! Mochi knocked the vase over.');
    }, 700);

  } else if (state === 2) {
    state = 3;
    setTimeout(() => {
      setPose('sitting');
      knockOver('books');
      knockOver('picture');
      say('Her books came off the shelf.');
    }, 700);

  } else if (state === 3) {
    state = 4;
    document.body.classList.add('chaos');
    setTimeout(() => {
      setPose('grumpy');
      knockOver('rug');     // rug goes last
      knockOver('vase');
      say(SPIRAL_LINE, true);
      startIdleTimer();
      // backup in case they never finish a fix - otherwise they'd never see the hint
      hintTimer = setTimeout(showHint, HINT_AFTER_MS);
    }, 700);

  } else if (state === 4) {
    chaosFixes++;
    setTimeout(() => {
      setPose('grumpy');
      const broke = knockOverSome(2, name);

      // say what broke, otherwise it looks like nothing is happening
      if (broke.length > 0) {
        say(LABELS[name] + ' back — and now ' + listNames(broke) + '.', true);
        announce(listNames(broke) + ' went out of place.');
      } else {
        say(CHAOS_LINES[(chaosFixes - 1) % CHAOS_LINES.length], true, true);
      }

      showHint();
      startIdleTimer();
    }, 700);
  }
}

// counts missed attempts, 5 of them ends the spiral
function registerMiss() {
  if (state !== 4) return;
  misses++;
  if (misses >= MAX_MISSES) reachCalm();
}

function showHint() {
  clearTimeout(hintTimer);
  hintEl.textContent = 'Mochi stopped trying a while ago. Maybe you could too…';
  hintEl.classList.add('show');
}

// state 5 happens by doing nothing. touching anything resets both timers
function startIdleTimer() {
  clearTimeout(idleTimer);
  clearTimeout(settleTimer);
  document.body.classList.remove('settling');

  if (state !== 4) return;

  settleTimer = setTimeout(() => document.body.classList.add('settling'), SETTLE_AFTER_MS);
  idleTimer = setTimeout(reachCalm, INACTIVITY_MS);
}

function reachCalm() {
  state = 5;
  clearTimeout(idleTimer);
  clearTimeout(hintTimer);
  clearTimeout(settleTimer);
  document.body.classList.remove('settling');

  document.body.classList.remove('chaos');
  document.body.classList.add('calm');
  hintEl.classList.remove('show');
  say('');
  setPose('sleeping');

  // room stays messy on purpose
  endingEl.classList.add('show');

  // disable the objects so they're not still in the tab order
  document.querySelectorAll('.object').forEach(el => { el.disabled = true; });

  announce('The room is calm now. The more you tried to fix, the more there ' +
           'was to fix. Let go of the need to control everything, so it no ' +
           'longer controls you. There\u2019s freedom in letting things be.');

  // focus the panel not the button! if the button has focus then pressing
  // space restarts the whole thing by accident
  endingEl.focus();
}

// ----- dragging -----

function showDropTarget(name) {
  const data = OBJECTS[name];
  const el = document.getElementById(name);
  const heightPct = (el.offsetHeight / scene.offsetHeight) * 100;
  const widthPct = (el.offsetWidth / scene.offsetWidth) * 100;

  dropTarget.style.left = data.home.left + '%';
  dropTarget.style.width = widthPct + '%';
  dropTarget.style.height = heightPct + '%';
  if (data.anchor === 'top') {
    dropTarget.style.top = data.home.v + '%';
    dropTarget.style.bottom = '';
  } else {
    dropTarget.style.bottom = data.home.v + '%';
    dropTarget.style.top = '';
  }
  dropTarget.classList.add('show');
}

function onPointerDown(e) {
  if (state === 5) return;
  const el = e.currentTarget;
  const name = el.dataset.object;

  // stops the focus outline showing after a click (safari keeps it otherwise)
  // tab still works
  e.preventDefault();

  drag = {
    name: name,
    el: el,
    startX: e.clientX,
    startY: e.clientY,
    startPos: currentPos(name),
    moved: false
  };

  el.setPointerCapture(e.pointerId);
  el.classList.add('dragging');
  showDropTarget(name);
  startIdleTimer();
}

function onPointerMove(e) {
  if (!drag) return;

  const rect = scene.getBoundingClientRect();
  const dx = ((e.clientX - drag.startX) / rect.width) * 100;
  const dy = ((e.clientY - drag.startY) / rect.height) * 100;

  if (Math.abs(e.clientX - drag.startX) > 3 || Math.abs(e.clientY - drag.startY) > 3) {
    drag.moved = true;
  }

  // dragging down = smaller bottom value
  const data = OBJECTS[drag.name];
  const v = data.anchor === 'top' ? drag.startPos.v + dy : drag.startPos.v - dy;

  place(drag.name, { left: drag.startPos.left + dx, v: v }, tidy[drag.name]);
}

function onPointerUp() {
  if (!drag) return;

  const name = drag.name;
  const data = OBJECTS[name];
  const pos = currentPos(name);

  drag.el.classList.remove('dragging');
  dropTarget.classList.remove('show');

  const moved = drag.moved;
  drag = null;

  const closeEnough =
    Math.abs(pos.left - data.home.left) < 9 &&
    Math.abs(pos.v - data.home.v) < 10;

  if (!moved) {
    // tap works too so dragging isn't the only option (wcag 2.5.7)
    if (!tidy[name]) onFixed(name);
    else registerMiss();
  } else if (closeEnough) {
    if (tidy[name]) place(name, data.home, true);
    else onFixed(name);
  } else if (tidy[name]) {
    place(name, data.home, true);          // already fixed, goes back
  } else {
    say('Not quite — drop it back where it belongs.');
  }

  startIdleTimer();
}

// keyboard version - arrows move it, enter puts it back
function onKeyDown(e) {
  if (state === 5) return;
  const name = e.currentTarget.dataset.object;
  const pos = currentPos(name);
  const step = 2;

  if (e.key === 'ArrowLeft') pos.left -= step;
  else if (e.key === 'ArrowRight') pos.left += step;
  else if (e.key === 'ArrowUp') pos.v += OBJECTS[name].anchor === 'top' ? -step : step;
  else if (e.key === 'ArrowDown') pos.v += OBJECTS[name].anchor === 'top' ? step : -step;
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (!tidy[name]) onFixed(name);
    startIdleTimer();
    return;
  } else {
    return;
  }

  e.preventDefault();
  place(name, pos, tidy[name]);
  startIdleTimer();
}

// ----- start / restart -----

function startGame() {
  state = 1;
  chaosFixes = 0;
  misses = 0;
  clearTimeout(idleTimer);
  clearTimeout(hintTimer);
  clearTimeout(settleTimer);

  document.body.classList.remove('chaos', 'calm', 'settling');
  endingEl.classList.remove('show');
  hintEl.classList.remove('show');
  hintEl.textContent = '';
  announce('');
  document.querySelectorAll('.object').forEach(el => { el.disabled = false; });
  setPose('sleeping');

  Object.keys(OBJECTS).forEach(name => {
    tidy[name] = true;
    place(name, OBJECTS[name].home, true);
  });

  // start with just the picture crooked
  knockOver('picture');

  say('Can we make Mochi’s room absolutely perfect?');
  setTimeout(() => {
    if (state === 1) say('That picture looks a little crooked…');
  }, 2600);
}

document.querySelectorAll('.object').forEach(el => {
  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerUp);
  el.addEventListener('keydown', onKeyDown);
});

againBtn.addEventListener('click', startGame);

startGame();
