// Meadowlight Cup — everything the eye sees, drawn on one canvas.
// One job: turn the match state into a frame — pitch, teams, ball,
// scoreboard, crowd, banners — with every colour set before it is used.
import {
  BOARD_TEXT, CANVAS_H, CANVAS_W, CENTRE, CROWD_COLS, CROWD_ROWS,
  GOAL_DEPTH, GOAL_HALF, MATCH_SECONDS, PITCH, PLAYER_R, BALL_R,
  STAMINA_MAX, TACKLE_TIME, TEAMS,
} from './config.js';
import { makeRng } from './random.js';

const STRIPES = 10;
const CROWD_COLORS = ['#e8d44d', '#e88a4d', '#4d8ae8', '#e84d6a', '#f2f2f2', '#7ddc8a', '#c98ae8'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function drawWorld(ctx, world) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawScoreboard(ctx, world);
  drawHintBar(ctx);
  if (world.phase === 'title') drawTitle(ctx);
  else if (world.phase === 'kickoff') drawCentreText(ctx, 'KICK-OFF', 'Press Enter to start the match');
  else if (world.phase === 'goal') drawGoalBanner(ctx, world);
  else if (world.phase === 'fulltime') drawFullTime(ctx, world);
  if (world.paused) drawCentreText(ctx, 'PAUSED', 'Press P to resume');
}

// The stands above the pitch: rows of crowd dots that jump when a goal goes in.
function drawStands(ctx, world) {
  ctx.fillStyle = '#12351c';
  ctx.fillRect(0, 0, CANVAS_W, PITCH.y);
  ctx.fillStyle = '#0d2a16';
  ctx.fillRect(0, PITCH.y - 14, CANVAS_W, 14);
  const rng = makeRng(world.seed * 31 + 7);
  const jumping = world.phase === 'goal' ? Math.max(0, 1 - world.celebrateT / 2.6) : 0;
  for (let row = 0; row < CROWD_ROWS; row++) {
    for (let col = 0; col < CROWD_COLS; col++) {
      const x = 14 + col * ((CANVAS_W - 28) / CROWD_COLS) + rng.range(-3, 3);
      const y = 16 + row * 22 + rng.range(-2, 2);
      const jump = jumping > 0 ? -Math.abs(Math.sin(world.time * 12 + col * 0.7 + row)) * 7 * jumping : 0;
      ctx.fillStyle = CROWD_COLORS[Math.floor(rng.next() * CROWD_COLORS.length)];
      ctx.beginPath();
      ctx.arc(x, y + jump, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The advertising boards between the stands and the pitch.
  ctx.fillStyle = '#f5f0dc';
  ctx.fillRect(0, PITCH.y - 14, CANVAS_W, 14);
  ctx.fillStyle = '#1d3f8a';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(BOARD_TEXT, CANVAS_W / 2, PITCH.y - 7);
}

// The striped pitch and its markings: touchlines, halfway line, centre
// circle, penalty boxes and arcs, six-yard boxes, spots, corner arcs.
function drawPitch(ctx) {
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379144';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / STRIPES, PITCH.y, PITCH.w / STRIPES + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTRE.x, PITCH.y);
  ctx.lineTo(CENTRE.x, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = -side; // boxes reach inward from the goal line
    const boxW = 150;
    const boxH = 260;
    const sixW = 62;
    const sixH = 150;
    ctx.strokeRect(Math.min(gx, gx + dir * boxW), CENTRE.y - boxH / 2, boxW, boxH);
    ctx.strokeRect(Math.min(gx, gx + dir * sixW), CENTRE.y - sixH / 2, sixW, sixH);
    // Penalty spot and arc.
    const spotX = gx + dir * 108;
    ctx.beginPath();
    ctx.arc(spotX, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, CENTRE.y, 62, side === -1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === -1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
  }
  // Corner arcs: a quarter circle opening into the pitch.
  const corners = [
    { cx: PITCH.x, cy: PITCH.y, a0: 0, a1: Math.PI / 2 },
    { cx: PITCH.x + PITCH.w, cy: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
    { cx: PITCH.x, cy: PITCH.y + PITCH.h, a0: -Math.PI / 2, a1: 0 },
    { cx: PITCH.x + PITCH.w, cy: PITCH.y + PITCH.h, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, 16, c.a0, c.a1);
    ctx.stroke();
  }
}

// Two goals with posts and nets, one at each end.
function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.x : PITCH.x + PITCH.w;
    const nx = gx + side * GOAL_DEPTH; // the net's back line
    // Net: a translucent box with a grid.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, nx), CENTRE.y - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = CENTRE.y - GOAL_HALF + (i * GOAL_HALF * 2) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx), y);
      ctx.lineTo(Math.max(gx, nx), y);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      const x = Math.min(gx, nx) + (i * GOAL_DEPTH) / 3;
      ctx.beginPath();
      ctx.moveTo(x, CENTRE.y - GOAL_HALF);
      ctx.lineTo(x, CENTRE.y + GOAL_HALF);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, CENTRE.y - GOAL_HALF, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, CENTRE.y + GOAL_HALF, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(gx - 2, CENTRE.y - GOAL_HALF, 4, GOAL_HALF * 2);
  }
}

function drawPlayers(ctx, world) {
  // The intended receiver gets a chevron so a pass reads at a glance.
  if (world.passTarget && !world.ball.owner) {
    const p = world.passTarget;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 14);
    ctx.lineTo(p.x - 7, p.y - PLAYER_R - 24);
    ctx.lineTo(p.x + 7, p.y - PLAYER_R - 24);
    ctx.closePath();
    ctx.fill();
  }
  for (const p of world.players) {
    const team = TEAMS[p.team];
    // Tackle press: a ring filling as the tackle closes in.
    if (p.tackleTimer > 0) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 5, -Math.PI / 2, -Math.PI / 2 + (p.tackleTimer / TACKLE_TIME) * Math.PI * 2);
      ctx.stroke();
    }
    // Shirt, trim ring, number.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.stroke();
    if (p.role === 'keeper') {
      // The keeper wears a sash.
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y + 8);
      ctx.lineTo(p.x + 8, p.y - 8);
      ctx.stroke();
    }
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.dir) * (PLAYER_R + 4), p.y + Math.sin(p.dir) * (PLAYER_R + 4));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    if (p.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      const w = 34;
      const frac = p.stamina / STAMINA_MAX;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w, 5);
      ctx.fillStyle = frac > 0.4 ? '#7ddc8a' : frac > 0.15 ? '#ffd94d' : '#e84d4d';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w * frac, 5);
    }
  }
  // Click target: a small marker where the controlled player is running to.
  if (world.clickTarget) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    const { x, y } = world.clickTarget;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x + 12, y);
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x, y + 12);
    ctx.stroke();
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Shadow on the ground, shrinking as the ball rises.
  const shadowScale = Math.max(0.4, 1 - b.z / 160);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 3, BALL_R * shadowScale + 2, (BALL_R * shadowScale + 2) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - b.z * 0.55; // a rising ball reads higher on screen
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x, by, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// The scoreboard pill: HAR chip, score, clock, score, EMB chip — each
// chip white text on its own colour, the fill set fresh before each draw.
function drawScoreboard(ctx, world) {
  const w = 250;
  const h = 40;
  const x = (CANVAS_W - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(10,20,12,0.85)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  const chipW = 52;
  const chipH = 26;
  const chipY = y + 7;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Home chip.
  ctx.fillStyle = TEAMS.home.shirt;
  roundRect(ctx, x + 8, chipY, chipW, chipH, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS.home.short, x + 8 + chipW / 2, chipY + chipH / 2 + 0.5);
  // Away chip.
  ctx.fillStyle = TEAMS.away.shirt;
  roundRect(ctx, x + w - 8 - chipW, chipY, chipW, chipH, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS.away.short, x + w - 8 - chipW / 2, chipY + chipH / 2 + 0.5);
  // Score and clock.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${world.score.home} – ${world.score.away}`, CANVAS_W / 2, y + 14);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(fmtClock(world.clock), CANVAS_W / 2, y + 32);
}

function drawHintBar(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / arrows move · Shift sprint · Space shoot · X pass · Tab switch player · Click run to a spot · P pause · R restart · M mute', CANVAS_W / 2, CANVAS_H - 22);
}

function drawCentreText(ctx, big, small) {
  ctx.fillStyle = 'rgba(8,18,10,0.55)';
  ctx.fillRect(0, CANVAS_H / 2 - 78, CANVAS_W, 110);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(big, CANVAS_W / 2, CANVAS_H / 2 - 34);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '18px sans-serif';
  ctx.fillText(small, CANVAS_W / 2, CANVAS_H / 2 + 12);
}

function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(8,18,10,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MEADOWLIGHT CUP', CANVAS_W / 2, 200);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px sans-serif';
  ctx.fillText('Harbor Blues vs Ember Reds  ·  5-a-side  ·  2 minutes', CANVAS_W / 2, 258);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '17px sans-serif';
  const lines = [
    'You are the Harbor Blues, in blue. Outplay the Ember Reds, in red.',
    'Move with WASD or the arrow keys, hold Shift to sprint, Space to shoot, X to pass.',
    'Tab switches player, click anywhere to run to that spot, P pauses, R restarts.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, 320 + i * 30));
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press Enter to kick off', CANVAS_W / 2, 450);
}

function drawGoalBanner(ctx, world) {
  const team = TEAMS[world.celebrateTeam];
  ctx.fillStyle = 'rgba(8,18,10,0.45)';
  ctx.fillRect(0, CANVAS_H / 2 - 78, CANVAS_W, 110);
  ctx.fillStyle = team.shirt;
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', CANVAS_W / 2, CANVAS_H / 2 - 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '22px sans-serif';
  ctx.fillText(`${team.name}  ${world.score.home} – ${world.score.away}`, CANVAS_W / 2, CANVAS_H / 2 + 22);
}

function drawFullTime(ctx, world) {
  const { home, away } = world.score;
  const result = home > away ? 'Harbor Blues win!' : away > home ? 'Ember Reds win!' : 'A draw — honours even.';
  ctx.fillStyle = 'rgba(8,18,10,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FULL-TIME', CANVAS_W / 2, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`Harbor Blues ${home} – ${away} Ember Reds`, CANVAS_W / 2, 244);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '22px sans-serif';
  ctx.fillText(result, CANVAS_W / 2, 292);
  const s = world.stats;
  const possTotal = Math.max(1, s.possession.home + s.possession.away);
  const possHome = Math.round((s.possession.home / possTotal) * 100);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '19px sans-serif';
  const lines = [
    `Shots   ${s.shots.home} – ${s.shots.away}`,
    `Possession   ${possHome}% – ${100 - possHome}%`,
    `Saves   ${s.saves.home} – ${s.saves.away}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, 350 + i * 32));
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press R to play again', CANVAS_W / 2, 480);
}
