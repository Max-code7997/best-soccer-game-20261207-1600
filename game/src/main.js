// Meadowlight Cup — wiring: the loop, the input, the sound, the status line.
// One job: own the browser side (canvas, keys, audio, announcements) and
// hand the match itself to world.js, the drawing to render.js.
import { CANVAS_H, CANVAS_W } from './config.js';
import { createWorld, startPlay, stepWorld, shotInfo } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld } from './render.js';
import { stageShot, shotState } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) ? seedParam : (Math.random() * 1e9) | 0;
const shotName = params.get('shot');

const input = createInput(canvas);
const audio = createAudio();
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

let world;
let shotMode = false;

if (shotName) {
  // A staged screenshot: freeze the world in the scene and render once.
  shotMode = true;
  world = stageShot(shotName, seed);
  world.events.length = 0;
  drawWorld(ctx, world);
  window.__shotInfo = shotState(world, shotName);
  window.__gameReady = true;
} else {
  world = createWorld(seed);
  world.phase = 'title';
  window.__shotInfo = shotInfo(world);
  window.__gameReady = false;
  requestAnimationFrame(frame);
}

let last = performance.now();
let paused = false;

function announce(text) {
  statusEl.textContent = text;
}

function drainEvents() {
  for (const e of world.events) {
    if (e.type === 'goal') {
      audio.cheer();
      const team = e.team === 'home' ? 'Harbor Blues' : 'Ember Reds';
      announce(`Goal! ${team} score. ${world.score.home} ${world.score.away}.`);
    } else if (e.type === 'save') {
      audio.save();
      announce(e.team === 'home' ? 'Save by the Harbor keeper!' : 'Save by the Ember keeper!');
    } else if (e.type === 'shot') {
      audio.kick();
    } else if (e.type === 'tackle') {
      audio.tackle();
    } else if (e.type === 'whistle') {
      audio.whistle(e.kind);
      if (e.kind === 'fulltime') {
        const { home, away } = world.score;
        announce(home > away ? `Full time. Harbor Blues win ${home} ${away}.` : away > home ? `Full time. Ember Reds win ${away} ${home}.` : `Full time. A ${home} ${away} draw.`);
      }
    }
  }
  world.events.length = 0;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const controls = input.read();
  if (controls.mute) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (controls.enter && (world.phase === 'title' || world.phase === 'kickoff')) {
    startPlay(world);
    announce('Kick off! Harbor Blues against Ember Reds.');
  }
  if (controls.pause && world.phase === 'play') {
    paused = !paused;
    announce(paused ? 'Paused.' : 'Resumed.');
  }
  // Restart runs last, so a pause pressed in the same frame cannot leave
  // the fresh match paused.
  if (controls.restart) {
    world = createWorld((Math.random() * 1e9) | 0);
    paused = false;
    startPlay(world);
    announce('New match. Harbor Blues kick off.');
  }
  if (!paused && world.phase === 'play') {
    stepWorld(world, dt, controls);
  } else if (!paused && (world.phase === 'goal' || world.phase === 'kickoff')) {
    stepWorld(world, dt, null);
  }
  drainEvents();
  world.paused = paused;
  drawWorld(ctx, world);
  window.__shotInfo = shotInfo(world);
  window.__gameReady = true;
  requestAnimationFrame(frame);
}
