// Meadowlight Cup — staged scenes for the screenshots.
// One job: given ?shot=play|start|goal|end&seed=N, fast-forward a fresh
// match on autopilot to that moment and freeze it there, so the driver
// can take a still of a real match state. Nothing here runs in normal play.
import { createWorld, simulate, shotInfo, startPlay } from './world.js';
import { MATCH_SECONDS } from './config.js';

// Stage one scene and return the world, frozen in it.
export function stageShot(name, seed) {
  const world = createWorld(seed);
  world.autopilot.home = true;
  world.events.length = 0;
  if (name === 'start') {
    // Kick-off formation, 2:00 on the clock, 0-0.
    world.phase = 'kickoff';
    return world;
  }
  if (name === 'play') {
    // Mid-match: run the autopilot until about half a minute is gone and
    // the match is flowing, then freeze mid-play.
    startPlay(world);
    const target = MATCH_SECONDS - 31;
    while (world.clock > target && world.phase !== 'fulltime') {
      simulate(world, 1);
      if (world.phase === 'goal') {
        // Let the celebration finish and the next kick-off start, so the
        // still is a live passage of play, not a banner.
        simulate(world, 4);
        if (world.phase === 'kickoff') startPlay(world);
      }
    }
    return world;
  }
  if (name === 'goal') {
    // Run until the Harbor Blues score, and freeze inside the celebration.
    // If a match ends with no home goal, replay it on a fresh seed — the
    // scene, not the seed, is what the screenshot needs.
    for (let attempt = 0; attempt < 5; attempt++) {
      const w = attempt === 0 ? world : createWorld(seed + attempt * 100);
      w.autopilot.home = true;
      w.events.length = 0;
      startPlay(w);
      while (w.phase !== 'fulltime') {
        if (w.phase === 'goal' && w.celebrateTeam === 'home') return w;
        simulate(w, 2);
        if (w.phase === 'kickoff') startPlay(w);
      }
    }
    return world;
  }
  // end: the whole match, frozen on the full-time screen.
  startPlay(world);
  for (let i = 0; i < 40 && world.phase !== 'fulltime'; i++) {
    simulate(world, 5);
    if (world.phase === 'kickoff') startPlay(world);
  }
  return world;
}

// The staged-shot state the screenshot driver reads.
export function shotState(world, name) {
  return { shot: name, ...shotInfo(world) };
}
