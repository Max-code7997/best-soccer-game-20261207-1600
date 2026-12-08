// Meadowlight Cup — tuning constants and team definitions.
// One job: every number the game balances on lives here, so a balance
// change is one edit and the rest of the code reads names, not magic.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch rect, in canvas pixels. Goals sit outside it, left and right.
export const PITCH = { x: 80, y: 96, w: 1120, h: 544 };
export const GOAL_HALF = 62; // half the goal-mouth width, in pixels
export const GOAL_DEPTH = 26;
export const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };

// Match length and celebration pauses (seconds).
export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATION = 2.6;
export const KICKOFF_AUTO_SECONDS = 1.2;

// Players and the ball.
export const PLAYER_R = 13;
export const BALL_R = 7;
export const RUN_SPEED = 235;
export const SPRINT_SPEED = 300;
export const AI_SPEED = 225;
export const CARRIER_SPRINT_KEEP = 0.98; // a sprinting carrier keeps 98% pace
export const DRIBBLE_OFFSET = 17; // ball glued this far ahead of its carrier

// Ball physics.
export const BALL_FRICTION = 1.15; // exponential damping, per second, rolling
export const BALL_GRAVITY = 520; // px/s^2 pulling a rising ball back down
export const BALL_BOUNCE = 0.45; // keep this much vertical speed on a bounce
export const BALL_MAX_Z = 90;

// Shooting, passing, tackling — the numbers the balance fixes settled on.
export const SHOT_SPEED = 760;
export const SHOT_COOLDOWN = 2.2; // seconds between one player's shots
export const SHOT_GRACE = 0.08; // loose-ball grace: the shooter cannot block his own shot
export const BLOCK_GRACE = 0.3; // grace after any block before the next deflection
export const AI_SHOOT_RANGE = 300; // AI only shoots inside this distance
export const AI_SHOOT_RATE = 1.0; // about one AI shot attempt a second, in range
export const PASS_SPEED = 460;
export const TRAP_LIMIT = 300; // a ball faster than this cannot be trapped...
export const PASS_CUSHION = 520; // ...unless it is a pass to its intended receiver
export const TACKLE_TIME = 0.9; // seconds pressed on a carrier to win the ball
export const TACKLE_RANGE = 26;

// Keepers.
export const KEEPER_DIVE_SPEED = 430; // diving at the projected crossing point
export const KEEPER_RUSH_RANGE = 130; // rush out to smother a carrier this close
export const KEEPER_PARRY_SPEED = 520; // parried shots fly back upfield this fast
export const KEEPER_REACH_Z = 48; // a keeper can reach a ball this high
export const SAVE_COUNT_INTERVAL = 1.0; // one counted save per keeper per second

// Stamina: sprint drains, rest refills; empty means no sprint until some is back.
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 26; // per second of sprinting
export const STAMINA_REFILL = 15; // per second while not sprinting
export const STAMINA_FLOOR = 20; // sprint re-enables above this

// The two teams. Original names, kits and numbers — no borrowed club.
export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Blues',
    short: 'HAR',
    shirt: '#2f6fd6',
    trim: '#ffffff',
    shorts: '#1d3f8a',
    attacks: 1, // attacks the right-hand goal
    numbers: [1, 4, 5, 8, 10],
  },
  away: {
    key: 'away',
    name: 'Ember Reds',
    short: 'EMB',
    shirt: '#d63a2f',
    trim: '#ffffff',
    shorts: '#7a1d16',
    attacks: -1, // attacks the left-hand goal
    numbers: [1, 3, 6, 7, 9],
  },
};

// Formation spots, as fractions of the pitch from the team's own goal.
// [goalkeeper, left back, right back, midfielder, forward]
export const FORMATION = [
  { fx: 0.06, fy: 0.5 },
  { fx: 0.3, fy: 0.22 },
  { fx: 0.3, fy: 0.78 },
  { fx: 0.55, fy: 0.5 },
  { fx: 0.78, fy: 0.5 },
];

// Crowd and board dressing.
export const CROWD_ROWS = 3;
export const CROWD_COLS = 64;
export const BOARD_TEXT = 'MEADOWLIGHT CUP  •  HARBOR BLUES  •  EMBER REDS  •  MAKE.FUN';
