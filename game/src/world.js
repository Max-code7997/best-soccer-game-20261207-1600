// Meadowlight Cup — the match: state, physics, AI and the rules.
// One job: everything about how a match plays, with no DOM in it, so a
// headless Node run can simulate whole matches for balance testing.
// The design it implements: 5-a-side, two minutes, Harbor Blues (you)
// against the AI Ember Reds, with the balance fixes listed in BUILD_LOG.
import {
  AI_SHOOT_RANGE, AI_SHOOT_RATE, AI_SPEED, BALL_BOUNCE, BALL_FRICTION,
  BALL_GRAVITY, BALL_MAX_Z, BALL_R, BLOCK_GRACE, CARRIER_SPRINT_KEEP,
  CENTRE, DRIBBLE_OFFSET, FORMATION, GOAL_CELEBRATION, GOAL_DEPTH,
  GOAL_HALF, KEEPER_DIVE_SPEED, KEEPER_PARRY_SPEED, KEEPER_REACH_Z,
  KEEPER_RUSH_RANGE, KICKOFF_AUTO_SECONDS, MATCH_SECONDS, PASS_CUSHION,
  PASS_SPEED, PITCH, PLAYER_R, RUN_SPEED, SAVE_COUNT_INTERVAL,
  SHOT_COOLDOWN, SHOT_GRACE, SHOT_SPEED, SPRINT_SPEED, STAMINA_DRAIN,
  STAMINA_FLOOR, STAMINA_MAX, STAMINA_REFILL, TACKLE_RANGE,
  TACKLE_TIME, TEAMS, TRAP_LIMIT,
} from './config.js';
import { makeRng } from './random.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- state

// A fresh match, seeded so staged screenshots and sims replay identically.
export function createWorld(seed = 7) {
  const world = {
    seed,
    rng: makeRng(seed),
    phase: 'title', // title | kickoff | play | goal | fulltime
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, looseTimer: 0, blockTimer: 0, lastTouch: 'home' },
    stats: {
      shots: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    goalTimer: 0,
    kickoffTimer: 0,
    celebrateTeam: null,
    celebrateT: 0,
    events: [],
    autopilot: { home: false, away: true },
    skill: { home: 1, away: 1 }, // 1 is the staging autopilot; lower is weaker
    controlled: 4, // index into the home side: the forward, by default
    clickTarget: null,
    passTarget: null,
    kickoffTeam: 'home',
    saveClock: { home: 0, away: 0 }, // one counted save per keeper per second
    time: 0,
  };
  placePlayers(world, 'home');
  return world;
}

// Put both teams on their formation spots for a kick-off.
export function placePlayers(world, kickoffTeam) {
  world.players = [];
  for (const side of ['home', 'away']) {
    const team = TEAMS[side];
    FORMATION.forEach((spot, i) => {
      // A team's formation is mirrored by which goal it attacks.
      const fx = team.attacks === 1 ? spot.fx : 1 - spot.fx;
      world.players.push({
        team: side,
        role: i === 0 ? 'keeper' : i === 4 ? 'forward' : i === 3 ? 'midfield' : 'defence',
        num: team.numbers[i],
        x: PITCH.x + fx * PITCH.w,
        y: PITCH.y + spot.fy * PITCH.h,
        vx: 0, vy: 0,
        dir: team.attacks === 1 ? 0 : Math.PI, // facing the goal it attacks
        stamina: STAMINA_MAX,
        canSprint: true,
        shootCd: 0,
        tackleTimer: 0,
        holdTimer: 0, // a player that just got the ball holds it briefly before passing
        aiTimer: 0,
        intent: { kind: 'hold', tx: 0, ty: 0 },
        holdBall: 0, // a keeper that just caught the ball waits, then clears
        controlled: false,
      });
    });
  }
  const kickoffSide = world.players.filter((p) => p.team === kickoffTeam);
  const forward = kickoffSide.find((p) => p.role === 'forward');
  // The kick-off forward stands beside the ball at the centre spot — a
  // kick-off, not a shot already lined up from 250 px out.
  forward.x = CENTRE.x + 26 * TEAMS[kickoffTeam].attacks;
  forward.y = CENTRE.y + 34;
  world.ball.x = CENTRE.x;
  world.ball.y = CENTRE.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = forward;
  world.ball.looseTimer = 0;
  world.ball.blockTimer = 0;
  world.ball.lastTouch = kickoffTeam;
  world.passTarget = null;
  world.players.forEach((p) => { p.controlled = false; });
  const homeForward = world.players.find((p) => p.team === 'home' && p.role === 'forward');
  homeForward.controlled = true;
  world.controlled = world.players.indexOf(homeForward);
  world.kickoffTeam = kickoffTeam;
  forward.holdTimer = 0.5; // the kick-off taker dribbles first, not an instant pass
}

// Reset for a kick-off after a goal (the conceding team kicks off) or the start.
export function kickoffReset(world, kickoffTeam) {
  placePlayers(world, kickoffTeam);
  world.phase = 'kickoff';
  world.kickoffTimer = KICKOFF_AUTO_SECONDS;
  world.events.push({ type: 'whistle', kind: 'kickoff' });
}

// Start play from the title screen or a kick-off.
export function startPlay(world) {
  if (world.phase === 'title' || world.phase === 'kickoff') {
    world.phase = 'play';
    world.events.push({ type: 'whistle', kind: 'start' });
  }
}

// ---------------------------------------------------------------- stepping

// One fixed step of the match. `controls` is the human input for this
// frame (null when the home side is on autopilot): {mx, my, sprint,
// shoot, pass, switch, click, enter}.
export function stepWorld(world, dt, controls) {
  world.time += dt;
  if (world.phase === 'goal') {
    world.goalTimer -= dt;
    world.celebrateT += dt;
    if (world.goalTimer <= 0) {
      const conceded = world.celebrateTeam === 'home' ? 'away' : 'home';
      kickoffReset(world, conceded);
    }
    return;
  }
  if (world.phase === 'kickoff') {
    world.kickoffTimer -= dt;
    if (world.autopilot.home && world.kickoffTimer <= 0) startPlay(world);
    return;
  }
  if (world.phase !== 'play') return;

  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'fulltime';
    world.events.push({ type: 'whistle', kind: 'fulltime' });
    return;
  }
  if (world.ball.owner) world.stats.possession[world.ball.owner.team] += dt;
  world.saveClock.home = Math.max(0, world.saveClock.home - dt);
  world.saveClock.away = Math.max(0, world.saveClock.away - dt);

  updatePlayers(world, dt, controls);
  updateBall(world, dt);
  checkGoal(world);
}

// The staged-shot state the screenshot driver reads.
export function shotInfo(world) {
  return {
    phase: world.phase,
    scoreHome: world.score.home,
    scoreAway: world.score.away,
    clock: Math.max(0, world.clock),
    shotsHome: world.stats.shots.home,
    shotsAway: world.stats.shots.away,
    savesHome: world.stats.saves.home,
    savesAway: world.stats.saves.away,
    possessionHome: Math.round(world.stats.possession.home),
    possessionAway: Math.round(world.stats.possession.away),
  };
}

// Run a match (or part of one) with both sides on autopilot, in fixed
// 1/60 s steps. Used by the staged screenshots and by headless sims.
export function simulate(world, seconds) {
  const wasHome = world.autopilot.home;
  world.autopilot.home = true;
  if (world.phase === 'title') startPlay(world);
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (world.phase === 'fulltime') break;
    stepWorld(world, 1 / 60, null);
  }
  world.autopilot.home = wasHome;
}

// ---------------------------------------------------------------- players

function goalX(team) {
  // The x of the goal a team attacks.
  return TEAMS[team].attacks === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

function ownGoalX(team) {
  return TEAMS[team].attacks === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

function teamOf(player) {
  return player.team;
}

function updatePlayers(world, dt, controls) {
  const ball = world.ball;
  for (const p of world.players) {
    p.shootCd = Math.max(0, p.shootCd - dt);
    p.holdTimer = Math.max(0, p.holdTimer - dt);
    p.aiTimer -= dt;
    const isHuman = !world.autopilot[p.team] && p.controlled;
    if (isHuman) {
      humanControl(world, p, dt, controls);
    } else {
      // A keeper reads a fast loose ball every step: a shot crosses the
      // box in a third of a second, and a 0.2 s decision gap is a goal.
      const ballFast = !ball.owner && Math.hypot(ball.vx, ball.vy) > 300;
      if (p.aiTimer <= 0 || (p.role === 'keeper' && ballFast)) {
        decide(world, p);
        p.aiTimer = 0.12 + world.rng.next() * 0.08;
      }
      followIntent(world, p, dt);
    }
    // Stamina: sprinting drains, resting refills.
    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
      if (p.stamina <= 0) p.canSprint = false;
    } else {
      p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REFILL * dt);
      if (p.stamina >= STAMINA_FLOOR) p.canSprint = true;
    }
    // Keep everyone on the pitch (keepers may step out to smother, a little).
    const margin = p.role === 'keeper' ? 40 : 0;
    p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
    p.y = clamp(p.y, PITCH.y, PITCH.y + PITCH.h);
  }
  // The human's Tab key cycles the controlled outfield player.
  if (controls && controls.switch) {
    cycleControlled(world);
  }
  // Tackles: a defender pressed on the carrier wins the ball outright.
  updateTackles(world, dt);
}

function cycleControlled(world) {
  const home = world.players.filter((p) => p.team === 'home' && p.role !== 'keeper');
  const current = world.players[world.controlled];
  const at = home.indexOf(current);
  const next = home[(at + 1) % home.length];
  world.players.forEach((p) => { p.controlled = false; });
  next.controlled = true;
  world.controlled = world.players.indexOf(next);
  world.clickTarget = null;
}

function humanControl(world, p, dt, controls) {
  const ball = world.ball;
  let mx = 0;
  let my = 0;
  if (controls) {
    mx = controls.mx || 0;
    my = controls.my || 0;
    if (controls.click) world.clickTarget = controls.click;
    if (controls.shoot) shoot(world, p);
    else if (controls.pass) pass(world, p);
  }
  if (world.clickTarget) {
    const d = dist(p.x, p.y, world.clickTarget.x, world.clickTarget.y);
    if (d < 14) {
      world.clickTarget = null;
    } else {
      mx = (world.clickTarget.x - p.x) / d;
      my = (world.clickTarget.y - p.y) / d;
    }
  }
  const len = Math.hypot(mx, my);
  const sprinting = !!(controls && controls.sprint && p.canSprint && len > 0.1);
  p.sprinting = sprinting;
  let speed = sprinting ? SPRINT_SPEED : RUN_SPEED;
  if (ball.owner === p && sprinting) speed *= CARRIER_SPRINT_KEEP;
  if (len > 0.01) {
    p.vx = (mx / len) * speed;
    p.vy = (my / len) * speed;
    p.dir = Math.atan2(my, mx);
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

// An AI player picks a job; followIntent below walks it there.
function decide(world, p) {
  const ball = world.ball;
  const rng = world.rng;
  const skill = world.skill[p.team];
  const gx = goalX(p.team);
  const ogx = ownGoalX(p.team);

  if (p.role === 'keeper') {
    decideKeeper(world, p);
    return;
  }
  if (ball.owner === p) {
    // With the ball: dribble at the goal, shoot in range, pass when pressed.
    const dGoal = dist(p.x, p.y, gx, CENTRE.y);
    const nearestFoe = nearestOpponent(world, p);
    const pressed = nearestFoe && dist(p.x, p.y, nearestFoe.x, nearestFoe.y) < 70;
    if (dGoal < AI_SHOOT_RANGE && p.shootCd <= 0 && rng.chance(AI_SHOOT_RATE * 0.15 * skill + 0.08)) {
      shoot(world, p);
      p.intent = { kind: 'hold', tx: p.x, ty: p.y };
      return;
    }
    if (pressed && p.holdTimer <= 0 && rng.chance(0.12 * skill + 0.05)) {
      pass(world, p);
      p.intent = { kind: 'hold', tx: p.x, ty: p.y };
      return;
    }
    // Dribble toward the goal, veering away from the nearest defender.
    let tx = gx;
    let ty = CENTRE.y + (p.y - CENTRE.y) * 0.4;
    if (nearestFoe) {
      const away = Math.atan2(p.y - nearestFoe.y, p.x - nearestFoe.x);
      tx = p.x + Math.cos(away) * 60 + (gx - p.x) * 0.5;
      ty = clamp(p.y + Math.sin(away) * 60, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    }
    p.intent = { kind: 'dribble', tx, ty };
    return;
  }
  if (ball.owner) {
    if (ball.owner.team === p.team) {
      // A team-mate has it: move to a support spot, shifted toward the ball.
      const spot = formationSpot(world, p);
      const shift = 0.35;
      const tx = spot.x + (ball.x - spot.x) * shift;
      const ty = clamp(spot.y + (ball.y - spot.y) * shift, PITCH.y + 24, PITCH.y + PITCH.h - 24);
      p.intent = { kind: 'support', tx, ty };
    } else {
      // Defending: the nearest outfield player presses the carrier, the
      // next one covers goal-side, the rest hold their shape.
      const carrier = ball.owner;
      const mates = world.players.filter((q) => q.team === p.team && q.role !== 'keeper');
      const sorted = [...mates].sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
      if (sorted[0] === p) {
        p.intent = { kind: 'press', tx: carrier.x, ty: carrier.y };
      } else if (sorted[1] === p) {
        // The second defender stands in the shooting lane, on the line
        // between the ball and the goal's centre, so shots meet a body.
        const tx = carrier.x + (ogx - carrier.x) * 0.45;
        const ty = CENTRE.y + (carrier.y - CENTRE.y) * 0.45;
        p.intent = { kind: 'cover', tx, ty };
      } else {
        // The rest condense toward the ball — a defence that stays on its
        // formation spots while the other side passes around it never wins
        // the ball back.
        const spot = formationSpot(world, p);
        const tx = spot.x + (carrier.x - spot.x) * 0.5;
        const ty = clamp(spot.y + (carrier.y - spot.y) * 0.5, PITCH.y + 24, PITCH.y + PITCH.h - 24);
        p.intent = { kind: 'support', tx, ty };
      }
    }
    return;
  }
  // Loose ball: the two nearest of each side chase it (a pass in flight
  // needs more than one reader), the intended receiver always runs onto
  // his pass, the rest hold shape.
  const mates = world.players.filter((q) => q.team === p.team && q.role !== 'keeper');
  const nearest = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (nearest[0] === p || nearest[1] === p || world.passTarget === p) {
    p.intent = { kind: 'chase', tx: ball.x + ball.vx * 0.12, ty: ball.y + ball.vy * 0.12 };
  } else {
    const spot = formationSpot(world, p);
    p.intent = { kind: 'support', tx: spot.x, ty: spot.y };
  }
}

function formationSpot(world, p) {
  const team = TEAMS[p.team];
  const idx = world.players.filter((q) => q.team === p.team).indexOf(p);
  const spot = FORMATION[idx];
  const fx = team.attacks === 1 ? spot.fx : 1 - spot.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + spot.fy * PITCH.h };
}

function nearestOpponent(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

// A keeper's job: hold the line, dive at a shot's crossing point, rush a
// carrier that gets too close.
function decideKeeper(world, p) {
  const ball = world.ball;
  // A keeper that just caught the ball clears it upfield after a beat.
  if (ball.owner === p) {
    p.holdBall += 0.15;
    if (p.holdBall > 0.6) {
      p.holdBall = 0;
      pass(world, p, true); // a clearance goes anyway, lane or not
    }
    p.intent = { kind: 'hold', tx: p.x, ty: p.y };
    return;
  }
  const ogx = ownGoalX(p.team);
  const lineX = ogx + (TEAMS[p.team].attacks === 1 ? 14 : -14);
  // Default: stand on the line between the ball and the goal's centre.
  let tx = lineX;
  let ty = clamp(CENTRE.y + (ball.y - CENTRE.y) * 0.45, CENTRE.y - GOAL_HALF + 10, CENTRE.y + GOAL_HALF - 10);
  let kind = 'hold';
  if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 350) {
    // A fast loose ball: dive at where it will cross our goal line.
    const towardUs = (TEAMS[p.team].attacks === 1 && ball.vx < 0) || (TEAMS[p.team].attacks === -1 && ball.vx > 0);
    if (towardUs && ball.vx !== 0) {
      const t = (ogx - ball.x) / ball.vx;
      if (t > 0 && t < 1.2) {
        const crossY = ball.y + ball.vy * t;
        if (Math.abs(crossY - CENTRE.y) < GOAL_HALF + 34) {
          tx = ogx + (TEAMS[p.team].attacks === 1 ? 10 : -10);
          ty = clamp(crossY, CENTRE.y - GOAL_HALF - 10, CENTRE.y + GOAL_HALF + 10);
          kind = 'dive';
        }
      }
    }
  }
  if (ball.owner && ball.owner.team !== p.team) {
    const dGoal = dist(ball.owner.x, ball.owner.y, ogx, CENTRE.y);
    if (dGoal < KEEPER_RUSH_RANGE) {
      tx = ball.owner.x;
      ty = ball.owner.y;
      kind = 'rush';
    }
  }
  p.intent = { kind, tx, ty };
}

function followIntent(world, p, dt) {
  const intent = p.intent;
  const dx = intent.tx - p.x;
  const dy = intent.ty - p.y;
  const d = Math.hypot(dx, dy);
  let speed = AI_SPEED * (0.85 + 0.15 * world.skill[p.team]);
  if (intent.kind === 'dive') speed = KEEPER_DIVE_SPEED;
  if (intent.kind === 'rush') speed = KEEPER_DIVE_SPEED * 0.9;
  if (intent.kind === 'press' || intent.kind === 'chase') speed = AI_SPEED * 1.1;
  p.sprinting = intent.kind === 'press' || intent.kind === 'chase' || intent.kind === 'dribble';
  if (d < 6) {
    p.vx = 0;
    p.vy = 0;
    p.sprinting = false;
    return;
  }
  // The carrier keeps nearly full pace while sprinting, but a defender
  // right on him slows him down — that is what lets tackles land.
  if (world.ball.owner === p && p.sprinting) {
    speed *= CARRIER_SPRINT_KEEP;
    const foe = nearestOpponent(world, p);
    if (foe && dist(p.x, p.y, foe.x, foe.y) < 60) speed *= 0.92;
  }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.dir = Math.atan2(dy, dx);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

// A tackle wins possession outright once a defender has pressed the
// carrier for TACKLE_TIME; the timer drains when the defender drops off.
function updateTackles(world, dt) {
  const ball = world.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of world.players) {
    if (p.team === carrier.team || p === carrier) continue;
    // A keeper smothers twice as fast as an outfield tackle.
    const tackleTime = p.role === 'keeper' ? TACKLE_TIME * 0.5 : TACKLE_TIME;
    if (dist(p.x, p.y, carrier.x, carrier.y) < TACKLE_RANGE) {
      p.tackleTimer += dt;
      if (p.tackleTimer >= tackleTime) {
        p.tackleTimer = 0;
        ball.owner = p;
        ball.lastTouch = p.team;
        world.passTarget = null;
        world.events.push({ type: 'tackle', team: p.team });
      }
    } else {
      p.tackleTimer = Math.max(0, p.tackleTimer - dt * 2);
    }
  }
}

// ---------------------------------------------------------------- the ball

function updateBall(world, dt) {
  const ball = world.ball;
  ball.looseTimer = Math.max(0, ball.looseTimer - dt);
  ball.blockTimer = Math.max(0, ball.blockTimer - dt);
  if (ball.owner) {
    // The ball rides just ahead of its carrier.
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.dir) * DRIBBLE_OFFSET;
    ball.y = o.y + Math.sin(o.dir) * DRIBBLE_OFFSET;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= BALL_GRAVITY * dt;
  if (ball.z <= 0) {
    if (ball.vz < -60) ball.vz = -ball.vz * BALL_BOUNCE;
    else { ball.z = 0; ball.vz = 0; }
  }
  if (ball.z > BALL_MAX_Z) ball.z = BALL_MAX_Z;
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }

  // The side walls bounce the ball back in; the goal lines are goals.
  if (ball.y - BALL_R < PITCH.y) { ball.y = PITCH.y + BALL_R; ball.vy = Math.abs(ball.vy) * 0.6; }
  if (ball.y + BALL_R > PITCH.y + PITCH.h) { ball.y = PITCH.y + PITCH.h - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.6; }
  if (ball.x - BALL_R < PITCH.x && Math.abs(ball.y - CENTRE.y) >= GOAL_HALF) {
    ball.x = PITCH.x + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.6;
  }
  if (ball.x + BALL_R > PITCH.x + PITCH.w && Math.abs(ball.y - CENTRE.y) >= GOAL_HALF) {
    ball.x = PITCH.x + PITCH.w - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  contactPlayers(world);
}

// What happens when the loose ball meets a player: a trap, a save, a
// parry, or a block — with the grace periods that stop a shooter
// blocking his own shot and a fast ball deflecting twice in a row.
function contactPlayers(world) {
  const ball = world.ball;
  // The loose-ball grace stops the shooter blocking his own shot: no
  // contact at all while it runs.
  if (ball.owner || ball.looseTimer > 0 || ball.blockTimer > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of world.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > PLAYER_R + BALL_R + 2) continue;
    if (ball.z > KEEPER_REACH_Z) continue; // too high to reach
    const isReceiver = world.passTarget === p;
    const trapLimit = isReceiver ? PASS_CUSHION : TRAP_LIMIT;
    if (speed <= trapLimit) {
      // Trap it: the ball is ours now.
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      world.passTarget = null;
      p.holdTimer = p.role === 'keeper' ? 0 : 0.8; // hold it before passing
      if (p.role === 'keeper') p.holdBall = 0;
      return;
    }
    // A fast ball: a keeper parries a shot at his own goal, anyone else blocks.
    const headingAtOwnGoal = (p.team === 'home' && ball.vx < 0) || (p.team === 'away' && ball.vx > 0);
    if (p.role === 'keeper' && headingAtOwnGoal && speed > 300) {
      if (world.saveClock[p.team] <= 0) {
        world.stats.saves[p.team] += 1;
        world.saveClock[p.team] = SAVE_COUNT_INTERVAL;
        world.events.push({ type: 'save', team: p.team });
      }
      // Parry it upfield toward the nearest team-mate, so the defending
      // side has a real chance to recover it — not straight across the
      // pitch to the other side's feet.
      let mate = null;
      let mateD = Infinity;
      for (const q of world.players) {
        if (q.team !== p.team || q === p) continue;
        const d = dist(p.x, p.y, q.x, q.y);
        if (d < mateD) { mateD = d; mate = q; }
      }
      const tx = mate ? mate.x : p.x + TEAMS[p.team].attacks * 300;
      const ty = mate ? mate.y : CENTRE.y + (world.rng.next() - 0.5) * 200;
      const ang = Math.atan2(ty - ball.y, tx - ball.x) + (world.rng.next() - 0.5) * 0.5;
      ball.vx = Math.cos(ang) * KEEPER_PARRY_SPEED * 0.9;
      ball.vy = Math.sin(ang) * KEEPER_PARRY_SPEED * 0.9;
      ball.vz = 60 + world.rng.next() * 80;
      ball.blockTimer = BLOCK_GRACE;
      ball.looseTimer = 0;
      return;
    }
    // An outfield block: the ball deflects, slower, and cannot deflect again at once.
    const ang = Math.atan2(ball.vy, ball.vx) + (world.rng.next() - 0.5) * 1.2;
    const ns = speed * 0.45;
    ball.vx = Math.cos(ang) * ns;
    ball.vy = Math.sin(ang) * ns;
    ball.blockTimer = BLOCK_GRACE;
    return;
  }
}

// Shoot at the goal the player's team attacks. Error grows with distance
// and with a defender right on the shooter, and a long shot rises — but
// never so high the keeper cannot reach it at the line (z <= 48).
export function shoot(world, p) {
  if (p.shootCd > 0 || world.phase !== 'play') return;
  const ball = world.ball;
  if (ball.owner !== p) return;
  const gx = goalX(p.team);
  const dGoal = dist(p.x, p.y, gx, CENTRE.y);
  const foe = nearestOpponent(world, p);
  const pressed = foe && dist(p.x, p.y, foe.x, foe.y) < 50;
  const err = 26 + dGoal * 0.28 + (pressed ? 30 : 0);
  const aimY = CENTRE.y + (world.rng.next() - 0.5) * 2 * err;
  const aimX = gx + (TEAMS[p.team].attacks === 1 ? 30 : -30);
  const ang = Math.atan2(aimY - p.y, aimX - p.x);
  ball.owner = null;
  ball.vx = Math.cos(ang) * SHOT_SPEED;
  ball.vy = Math.sin(ang) * SHOT_SPEED;
  ball.vz = Math.min(190, 40 + world.rng.next() * (60 + dGoal * 0.25));
  ball.looseTimer = SHOT_GRACE;
  ball.blockTimer = 0;
  ball.lastTouch = p.team;
  p.shootCd = SHOT_COOLDOWN;
  world.passTarget = null;
  world.stats.shots[p.team] += 1;
  world.events.push({ type: 'shot', team: p.team });
}

// How far a point stands from a line segment — the passing-lane check.
function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  return dist(px, py, x1 + t * dx, y1 + t * dy);
}

// Pass to the best team-mate: forward progress and openness win, and the
// lane must be clear — a pass through a defender's feet is a turnover,
// not a pass. The receiver runs onto it and can cushion a ball up to
// PASS_CUSHION. A keeper's clearance (force) goes anyway.
export function pass(world, p, force = false) {
  const ball = world.ball;
  if (ball.owner !== p || world.phase !== 'play') return;
  if (!force && p.holdTimer > 0) return;
  let best = null;
  let bestScore = -Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p) continue;
    const forward = (q.x - p.x) * TEAMS[p.team].attacks;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < 30) continue;
    // Is the lane clear? An opponent standing on the segment blocks it.
    let blocked = false;
    for (const foe of world.players) {
      if (foe.team === p.team) continue;
      if (distanceToSegment(foe.x, foe.y, p.x, p.y, q.x, q.y) < 45) { blocked = true; break; }
    }
    if (blocked && !force) continue;
    let openness = Infinity;
    for (const foe of world.players) {
      if (foe.team === p.team) continue;
      openness = Math.min(openness, dist(q.x, q.y, foe.x, foe.y));
    }
    const score = forward * 1.2 + openness * 0.8 - d * 0.25 - (blocked ? 500 : 0);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return;
  // Lead the receiver slightly along his run.
  const lead = 0.12;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const ang = Math.atan2(ty - p.y, tx - p.x);
  ball.owner = null;
  ball.vx = Math.cos(ang) * PASS_SPEED;
  ball.vy = Math.sin(ang) * PASS_SPEED;
  ball.vz = 0;
  ball.looseTimer = SHOT_GRACE;
  ball.blockTimer = 0;
  ball.lastTouch = p.team;
  world.passTarget = best;
  world.events.push({ type: 'pass', team: p.team });
}

// ---------------------------------------------------------------- goals

function checkGoal(world) {
  const ball = world.ball;
  if (ball.owner || world.phase !== 'play') return;
  const inMouth = Math.abs(ball.y - CENTRE.y) < GOAL_HALF;
  if (!inMouth || ball.z >= 40) {
    // Over the bar: the ball sails on and the back wall sends it back.
    if (ball.z >= 40 && ball.x < PITCH.x - GOAL_DEPTH) {
      ball.vx = Math.abs(ball.vx) * 0.4;
      ball.x = PITCH.x - GOAL_DEPTH;
    }
    if (ball.z >= 40 && ball.x > PITCH.x + PITCH.w + GOAL_DEPTH) {
      ball.vx = -Math.abs(ball.vx) * 0.4;
      ball.x = PITCH.x + PITCH.w + GOAL_DEPTH;
    }
    return;
  }
  let scorer = null;
  if (ball.x - BALL_R <= PITCH.x) scorer = 'away'; // into the left goal: Ember scores
  else if (ball.x + BALL_R >= PITCH.x + PITCH.w) scorer = 'home';
  if (!scorer) return;
  world.score[scorer] += 1;
  world.phase = 'goal';
  world.goalTimer = GOAL_CELEBRATION;
  world.celebrateTeam = scorer;
  world.celebrateT = 0;
  world.events.push({ type: 'goal', team: scorer });
}
