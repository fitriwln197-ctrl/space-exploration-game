// STARLIGHT SALVAGE — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The world itself is much
// larger (WORLD) and the camera follows the ship.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2600 };
export const HOME = { x: 1800, y: 1300 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission length in seconds; when it hits zero the mission ends in a tally. */
export const MISSION_SECONDS = 180;

export const SHIP = {
  radius: 14,
  thrust: 300,
  turn: 3.4,
  drag: 0.35,
  maxSpeed: 430,
  brake: 240,
  hull: 100,
  fuel: 100,
  fuelBurn: 3.2,
  scanCost: 4,
  scanRange: 260,
  scanCooldown: 1.2,
  invulnerable: 1.4,
};

export const ASTEROID = {
  countStart: 26,
  countPerDiscovery: 4,
  countMax: 64,
  minRadius: 10,
  maxRadius: 30,
  speed: 26,
  speedPerDiscovery: 3,
  damage: 16,
};

export const SALVAGE = {
  count: 14,
  respawn: 2.5,
  baseValue: 10,
  /** Value grows with distance from home: tier 0 near home, tier 3 at the rim. */
  tierBonus: 12,
  comboWindow: 3,
  comboMax: 5,
};

export const DISCOVERY = {
  basePoints: 150,
  tierBonus: 75,
  /** Scanning a site reveals this many bonus salvage pickups nearby. */
  revealsSalvage: 3,
};

/** Planets, depots and anomalies, in order of distance from home. */
export const SITES = [
  { id: 'ember', name: 'Ember-3', kind: 'planet', x: 1380, y: 980, radius: 74, color: '#f97316', ring: false, blurb: 'molten world, rivers of glass' },
  { id: 'tide', name: 'Tidepool', kind: 'planet', x: 2280, y: 960, radius: 58, color: '#22d3ee', ring: true, blurb: 'shallow seas, old beacons' },
  { id: 'hollow', name: 'Hollow Rock', kind: 'planet', x: 1150, y: 1780, radius: 46, color: '#a78bfa', ring: false, blurb: 'hollow core, strange echoes' },
  { id: 'verdant', name: 'Verdant-9', kind: 'planet', x: 2560, y: 1760, radius: 88, color: '#34d399', ring: true, blurb: 'jungle canopy over ruins' },
  { id: 'frost', name: 'Frostbite', kind: 'planet', x: 2950, y: 620, radius: 64, color: '#93c5fd', ring: false, blurb: 'frozen oceans, buried ships' },
  { id: 'anomaly-a', name: 'The Hum', kind: 'anomaly', x: 760, y: 640, radius: 40, color: '#f472b6', ring: false, blurb: 'a signal with no sender' },
  { id: 'anomaly-b', name: 'Dead Relay', kind: 'anomaly', x: 3050, y: 2150, radius: 40, color: '#fbbf24', ring: false, blurb: 'a relay that still answers' },
];

export const DEPOTS = [
  { id: 'depot-a', name: 'Fuel Depot K-2', x: 900, y: 1500, radius: 52 },
  { id: 'depot-b', name: 'Fuel Depot K-7', x: 2700, y: 1250, radius: 52 },
];

/** Palette: HUD / Sci-Fi FUI — deep space, star white, launch blue, salvage gold. */
export const PALETTE = {
  backdrop: '#0b0b10',
  nebulaA: '#16213e',
  nebulaB: '#3b1d4e',
  star: '#f8fafc',
  accent: '#3b82f6',
  accentSoft: '#60a5fa',
  gold: '#f59e0b',
  fuel: '#22d3ee',
  hull: '#34d399',
  danger: '#ef4444',
  panel: '#101827',
  panelEdge: '#1e293b',
  text: '#f8fafc',
  muted: '#94a3b8',
  scan: '#f472b6',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';

/** Easing tokens (animate skill): strong ease-out for UI, ease-in-out for motion. */
export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
