export const tune = {
  radius: 5.25,
  angle: 14.5,
  height: [0.18, 0.08, 0, 0.08, 0.18],
  glove: 0.082,
  orb: 0.125,
  mine: 0.108,
  head: 0.106,
  torso: 0.123,
  neck: 0.15,
  chest: 0.44,
  calibration: 0.48,
  reachMin: 0.36,
  reachMax: 0.48,
  lateral: 0.255,
  speed: 0.63,
  forward: 0.26,
  smooth: 0.043,
  recovery: 1.15,
  frameGap: 0.24,
  followThrough: 0.32,
  minFlight: 0.68,
  maxOrbSpeed: 5.9,
  warn: 0.52,
  separation: 0.56,
  mixedGap: 1.02,
  dodgeOffset: 0.085,
  hitTime: 0.32,
  pulseTime: 0.28,
  cooldown: 0.55,
  volume: 0.07,
  vibration: 0.36,
  orbVibration: 0.5,
  orbVibrationMs: 45,
  mineVibration: 0.78,
  mineVibrationMs: 145,
  tiers: [
    {
      score: 0,
      lanes: [1, 2, 3],
      limit: 1,
      orbSeconds: 1.24,
      mineSpeed: 2.12,
      interval: 1.32,
      danger: 0.14,
    },
    {
      score: 10,
      lanes: [0, 1, 2, 3, 4],
      limit: 2,
      orbSeconds: 0.98,
      mineSpeed: 2.43,
      interval: 1.02,
      danger: 0.2,
    },
    {
      score: 30,
      lanes: [0, 1, 2, 3, 4],
      limit: 3,
      orbSeconds: 0.9,
      mineSpeed: 2.74,
      interval: 0.61,
      danger: 0.26,
    },
  ],
};
export type Phase =
  | 'READY'
  | 'CALIBRATING'
  | 'PRACTICE_ORB'
  | 'PRACTICE_MINE'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'RESULTS';
export type Reason = '' | 'Five consecutive misses' | 'Danger mine contact';
export type Score = {
  score: number;
  streak: number;
  misses: number;
  reason: Reason;
};
export type Outcome = 'hit' | 'miss' | 'contact' | 'cancel' | 'dodge';
export const isPractice = (phase: Phase) =>
  phase === 'PRACTICE_ORB' || phase === 'PRACTICE_MINE';
export function resolve(s: Score, event: { done: boolean }, outcome: Outcome) {
  if (event.done || s.reason) return false;
  event.done = true;
  if (outcome === 'hit') {
    s.score++;
    s.streak = 0;
  }
  if (outcome === 'miss') {
    s.misses++;
    if (++s.streak >= 5) s.reason = 'Five consecutive misses';
  }
  if (outcome === 'contact') s.reason = 'Danger mine contact';
  return true;
}
export function nextPhase(
  phase: Phase,
  signal:
    | 'enter'
    | 'strike'
    | 'practice-complete'
    | 'go'
    | 'end'
    | 'finish'
    | 'again'
    | 'exit'
    | 'loss'
    | 'recover',
  resume: Phase = 'CALIBRATING',
): Phase {
  if (signal === 'exit') return 'READY';
  if (
    signal === 'loss' &&
    (phase === 'PLAYING' ||
      phase === 'CALIBRATING' ||
      phase === 'COUNTDOWN' ||
      isPractice(phase))
  )
    return 'PAUSED';
  if (signal === 'recover' && phase === 'PAUSED') return resume;
  if (
    (signal === 'enter' && phase === 'READY') ||
    (signal === 'again' && phase === 'RESULTS')
  )
    return 'CALIBRATING';
  if (signal === 'strike' && phase === 'CALIBRATING') return 'PRACTICE_ORB';
  if (signal === 'practice-complete' && phase === 'PRACTICE_ORB')
    return 'PRACTICE_MINE';
  if (signal === 'practice-complete' && phase === 'PRACTICE_MINE')
    return 'COUNTDOWN';
  if (signal === 'go' && phase === 'COUNTDOWN') return 'PLAYING';
  if (signal === 'end' && phase === 'PLAYING') return 'GAME_OVER';
  if (signal === 'finish' && phase === 'GAME_OVER') return 'RESULTS';
  return phase;
}
const key = 'portal-punch.best.v1';
export function best(
  score: number,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
) {
  try {
    const db = storage ?? localStorage;
    const value = Number(db.getItem(key));
    if (Number.isSafeInteger(value) && value >= score) return value;
    db.setItem(key, String(score));
  } catch {
    /* Private browsing can deny even access to the storage object. */
  }
  return score;
}
export function seeded(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function tier(score: number) {
  const [easy, medium, hard] = tune.tiers;
  return score >= hard.score ? hard : score >= medium.score ? medium : easy;
}
// Match reaction time across launch distances, including portal drift.
export function orbSeconds(score: number) {
  const [easy, medium, hard] = tune.tiers;
  if (score >= hard.score) return hard.orbSeconds;
  const a = score < medium.score ? easy : medium;
  const b = score < medium.score ? medium : hard;
  const fraction = (score - a.score) / (b.score - a.score);
  return a.orbSeconds + fraction * (b.orbSeconds - a.orbSeconds);
}
export function gate(i: number) {
  const out = { x: 0, y: 0, z: 0 };
  placeGate(out, i, 0, false);
  return out;
}
export function placeGate(out: Point, i: number, t: number, moving: boolean) {
  const a = ((i - 2) * tune.angle * Math.PI) / 180;
  const depth = moving ? 0.24 * Math.sin(t * 0.83 + i * 1.7) : 0;
  out.x = Math.sin(a) * (tune.radius + depth);
  out.y = tune.height[i] + (moving ? 0.26 * Math.sin(t * 1.09 + i * 2.1) : 0);
  out.z = -Math.cos(a) * (tune.radius + depth);
}
export type Plan = {
  lane: number;
  mine: boolean;
  x: number;
  y: number;
  z: number;
  from: Point;
  start: number;
  arrival: number;
  end: number;
};
export function order(a: Plan, b: Plan) {
  return a.arrival - b.arrival || a.lane - b.lane;
}
export function fair(p: Plan, active: Plan[], score: number, previous: number) {
  const d = tier(score);
  if (
    active.length >= d.limit ||
    !d.lanes.includes(p.lane) ||
    p.arrival - p.start < tune.minFlight - 1e-6
  )
    return false;
  if ((previous === 0 || previous === 4) && (p.lane === 0 || p.lane === 4))
    return false;
  if (
    !p.mine &&
    (Math.abs(p.x) > tune.lateral ||
      p.y < -0.35 ||
      p.y > -0.08 ||
      -p.z < tune.reachMin ||
      -p.z > tune.reachMax)
  )
    return false;
  if (
    p.mine &&
    (Math.abs(p.x) > tune.dodgeOffset || p.z !== 0 || p.y < -0.36 || p.y > 0)
  )
    return false;
  return active.every((q) => {
    if ((p.mine && q.mine) || p.lane === q.lane) return false;
    const mixed = p.mine !== q.mine;
    if (
      mixed &&
      (Math.abs(p.lane - q.lane) < 2 ||
        (p.x * q.x > 0 && Math.abs(p.x - q.x) < 0.11))
    )
      return false;
    return (
      Math.abs(q.arrival - p.arrival) >=
      (mixed ? tune.mixedGap : tune.separation)
    );
  });
}
export function plan(
  now: number,
  score: number,
  active: Plan[],
  previous: number,
  reach: number,
  rng: () => number,
  force?: boolean,
  portals?: readonly { position: Point }[],
  solo: 'left' | 'right' | undefined = undefined,
): Plan | undefined {
  const d = tier(score);
  if (active.length >= d.limit) return;
  const mine =
    force ?? (score >= 2 && rng() < d.danger && !active.some((q) => q.mine));
  for (let i = 0; i < 12; i++) {
    const lane = d.lanes[Math.floor(rng() * d.lanes.length)],
      g = portals ? portals[lane].position : gate(lane);
    const x = mine
      ? (lane < 2 ? -1 : 1) * tune.dodgeOffset
      : (lane - 2) * (solo ? 0.047 : 0.104) +
        (rng() - 0.5) * 0.085 +
        (solo === 'left' ? -0.07 : solo === 'right' ? 0.07 : 0);
    const y = mine ? (rng() < 0.5 ? -0.045 : -0.27) : -0.12 - rng() * 0.18;
    const z = mine ? 0 : -reach,
      start = now + tune.warn;
    const distance = Math.hypot(x - g.x, y - g.y, z - g.z);
    const flight = mine
      ? distance / d.mineSpeed
      : Math.max(orbSeconds(score), distance / tune.maxOrbSpeed);
    const p = {
      x,
      y,
      z,
      lane,
      mine,
      from: { x: g.x, y: g.y, z: g.z },
      start,
      arrival: start + flight,
      // Use distance along the path, even for nearly sideways launches.
      end: start + flight * (1 + tune.followThrough / distance),
    };
    if (fair(p, active, score, previous)) return p;
  }
}
export type Point = { x: number; y: number; z: number };
export function planPractice(
  now: number,
  mine: boolean,
  reach: number,
  from: Point,
): Plan {
  const y = mine ? -0.27 : -0.2;
  const z = mine ? 0 : -reach;
  const start = now + tune.warn;
  const flight = mine ? 2.74 : 1.86;
  const distance = Math.hypot(from.x, from.y - y, from.z - z);
  return {
    lane: 2,
    mine,
    x: 0,
    y,
    z,
    from: { x: from.x, y: from.y, z: from.z },
    start,
    arrival: start + flight,
    end: start + flight * (1 + tune.followThrough / distance),
  };
}
export function samplePath(out: Point, p: Plan, u: number) {
  const from = p.from;
  out.x = from.x + (p.x - from.x) * u;
  out.y = from.y + (p.y - from.y) * u;
  out.z = from.z + (p.z - from.z) * u;
}
// Closest relative approach of two moving spheres during a frame.
export function sweep(a: Point, b: Point, c: Point, d: Point, r: number) {
  const x = a.x - c.x,
    y = a.y - c.y,
    z = a.z - c.z;
  const u = b.x - d.x - x,
    v = b.y - d.y - y,
    w = b.z - d.z - z;
  const t = Math.max(
    0,
    Math.min(1, -(x * u + y * v + z * w) / (u * u + v * v + w * w || 1)),
  );
  return (x + t * u) ** 2 + (y + t * v) ** 2 + (z + t * w) ** 2 <= r * r;
}
export function strikes(a: Point, b: Point, prev: Point, pos: Point, v: Point) {
  const speed2 = v.x * v.x + v.y * v.y + v.z * v.z;
  return (
    speed2 >= tune.speed ** 2 &&
    -v.z >= tune.forward &&
    v.x * (a.x - prev.x) + v.y * (a.y - prev.y) + v.z * (a.z - prev.z) > 0 &&
    sweep(a, b, prev, pos, tune.glove + tune.orb)
  );
}
