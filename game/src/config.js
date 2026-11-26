// Sky Rings: tuning and constants. One place for every number the game plays by,
// so a level, a speed or a colour is one edit, never a hunt through the code.
const SKY = {
  // Canvas the game draws in (CSS scales it to the window, letterboxed).
  VIEW_W: 960,
  VIEW_H: 540,
  // Perspective: how strongly distance shrinks things on screen.
  FOCAL: 420,
  // How far ahead the world is drawn, in metres.
  VIEW_DIST: 1600,
  // Ground bands: how many depth slices the terrain is drawn in.
  GROUND_BANDS: 46,
};

// Flight model: speeds in metres per second, altitudes in metres, angles in radians.
const FLIGHT = {
  MIN_SPEED: 42, // below this the jet stalls and sinks
  CRUISE_SPEED: 78,
  MAX_SPEED: 132,
  BOOST_SPEED: 168,
  THROTTLE_RATE: 0.45, // throttle 0..1 gained or lost per second
  TURN_RATE: 0.5, // heading change per second at full steer
  TURN_SPEED_GAIN: 0.55, // extra turn authority as speed rises
  CLIMB_RATE: 55, // vertical speed per second at full pitch
  SINK_RATE: 26, // how fast the jet sinks when stalled
  BANK_MAX: 0.85, // visual bank angle at full steer
  CEILING: 900, // highest the jet can climb
  GROUND_CLEARANCE: 4, // metres above the terrain that still counts as flying
};

// The course: rings to fly through, hazards to dodge, and the clock.
const COURSE = {
  RING_RADIUS: 30,
  RING_SPACING: 340, // metres between rings along the course
  FIRST_RING_Z: 700,
  RING_PASS_TOLERANCE: 60, // metres past a ring before it counts as missed
  RING_SCORE: 100,
  COMBO_MAX: 5, // combo multiplier caps at x5
  NEAR_MISS_SCORE: 25,
  LEVEL_BONUS: 500,
  TIME_BONUS_PER_SEC: 10,
  BASE_TIME: 100, // seconds on the clock when a level starts
  TIME_PER_RING: 6, // seconds added each time a ring is flown through
  RESPAWN_TIME: 45, // seconds on the clock after losing a life
  LIVES: 3,
  BOOST_MAX: 100,
  BOOST_DRAIN: 38, // boost points per second while boosting
  BOOST_REGEN: 9, // boost points per second while not boosting
  RING_BOOST_REFILL: 30, // boost points a ring gives back
};

// Levels: each level flies faster, winds harder and hides more hazards.
function levelSpec(level) {
  return {
    rings: 6 + level * 2, // level 1: 8 rings, level 2: 10, ...
    speedBase: Math.min(FLIGHT.CRUISE_SPEED + (level - 1) * 7, 108),
    wind: Math.min(0.35 + level * 0.12, 1.0), // how far the course wanders sideways
    peaks: 4 + level * 3, // mountain peaks along the course
    balloons: 3 + level * 2, // hot-air balloons to dodge
    time: COURSE.BASE_TIME + level * 10,
  };
}

// Colours: dusk sky, sunlit fields, and the jet's own paint.
const PALETTE = {
  SKY_TOP: '#1c2f63',
  SKY_MID: '#4a6fae',
  SKY_HORIZON: '#f7b267',
  SUN_CORE: '#fff3c4',
  SUN_GLOW: 'rgba(255, 190, 90, 0.55)',
  FAR_RIDGE: '#5d6f9e',
  NEAR_RIDGE: '#3e4f7d',
  FIELD_A: '#6b9a52',
  FIELD_B: '#7d8f57',
  FIELD_C: '#a89a5e',
  FIELD_D: '#557d4e',
  RIVER: '#3f7fb8',
  TOWN: '#7d7468',
  RUNWAY: '#3c3f46',
  RUNWAY_LINE: '#f2f2e8',
  RING: '#37f2d4',
  RING_NEXT: '#ffd166',
  RING_MISSED: '#8a8f98',
  PLANE_BODY: '#dfe6ee',
  PLANE_BELLY: '#8fa3b8',
  PLANE_ACCENT: '#e63946',
  PLANE_CANOPY: '#1d3557',
  HUD_TEXT: '#ffffff',
  HUD_DIM: 'rgba(255, 255, 255, 0.65)',
  HUD_PANEL: 'rgba(8, 14, 30, 0.55)',
  HUD_WARN: '#ff5964',
  HUD_GOOD: '#37f2d4',
};
