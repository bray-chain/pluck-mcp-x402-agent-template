// Prawowo battle.training controller v1 (Season 3)
// Original controller: objective assignment, focus fire on the weakest visible
// contact, target leading, halt-to-fire (zero dispersion), range-band kiting
// with front armour toward the enemy, artillery dodging, ammo resupply.
const FP = 65536, FULL = 4096;
let rules, map, side, spawn = {}, home = {}, lastSeen = {}, blockedUntil = {}, reassignAt = 0;

function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function angleTo(ax, ay, bx, by) { return Math.round((Math.atan2(by - ay, bx - ax) / (2 * Math.PI)) * FULL) & (FULL - 1); }
function angDiff(a, b) { let d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
function passable(x, y) {
  const tx = Math.floor(x / FP), ty = Math.floor(y / FP);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return (rules.terrainSpeed[map.terrain[ty * map.width + tx]] ?? 0) > 0;
}
function terrainSpeedAt(x, y) {
  const tx = Math.floor(x / FP), ty = Math.floor(y / FP);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
  return rules.terrainSpeed[map.terrain[ty * map.width + tx]] ?? 0;
}
// steer toward a goal point, sampling headings for passability + progress
function drive(order, u, gx, gy, reverse) {
  const spec = rules.units[u.kind];
  const want = angleTo(u.x, u.y, gx, gy);
  let bestA = want, bestScore = -1e18;
  for (let i = 0; i < 16; i++) {
    const a = (want + i * 256 - 2048 + FULL) & (FULL - 1);
    const rad = (a / FULL) * 2 * Math.PI;
    const lx = u.x + Math.cos(rad) * FP * 2.2, ly = u.y + Math.sin(rad) * FP * 2.2;
    if (!passable(lx, ly)) continue;
    let score = -dist(lx, ly, gx, gy) / FP + terrainSpeedAt(lx, ly) * 2 - Math.abs(angDiff(want, a)) / 512;
    if (score > bestScore) { bestScore = score; bestA = a; }
  }
  const d = angDiff(u.heading, bestA);
  order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
  order.throttle = reverse ? -FP : (Math.abs(d) > 700 ? Math.round(FP * 0.25) : FP);
}
function face(order, u, tx, ty) {
  const spec = rules.units[u.kind];
  const d = angDiff(u.heading, angleTo(u.x, u.y, tx, ty));
  order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
}

globalThis.controller = {
  draft(h) {
    const d = h.draft;
    if (!d) return undefined;
    const pick = ["missile", "mbt", "mbt"];
    const cost = pick.reduce((c, k) => c + (d.costs[k] ?? 99), 0);
    return cost <= d.budget && pick.every(k => d.roster.includes(k)) ? pick : undefined;
  },
  hello(h) {
    rules = h.rules; map = h.map; side = h.side;
    spawn = {}; home = {}; lastSeen = {}; blockedUntil = {};
    for (const u of h.units || []) spawn[u.id] = [u.x, u.y];
  },
  tick(o) {
    const orders = [];
    const alive = o.units.filter(u => u.alive);
    for (const c of o.contacts) lastSeen[c.id] = { ...c, tick: o.tick };
    // ---- objective assignment (re-evaluated periodically) ----
    if (o.tick >= reassignAt) {
      reassignAt = o.tick + 150;
      const objs = (o.objectives || []).slice();
      const taken = {};
      // scouts first (fast flankers), then mbts
      const sorted = alive.slice().sort((a, b) => (a.kind === "scout" ? 0 : 1) - (b.kind === "scout" ? 0 : 1));
      for (const u of sorted) {
        let best = null, bs = -1e18;
        for (let i = 0; i < objs.length; i++) {
          const ob = objs[i];
          const dTiles = dist(u.x, u.y, ob.x, ob.y) / FP;
          let s = ob.weight * 30 - dTiles * 0.7 - (taken[i] || 0) * 14;
          if (ob.owner === side && ob.state === "held") s -= 10; // already ours: prefer expanding
          if (ob.owner !== null && ob.owner !== side) s += 6;    // contest theirs
          if (u.kind === "mbt") s += ob.weight * 6;               // heavies to heavy points
          if (s > bs) { bs = s; best = i; }
        }
        if (best !== null) { home[u.id] = best; taken[best] = (taken[best] || 0) + 1; }
      }
    }
    // ---- focus target: weakest contact the squad can actually hurt ----
    let focus = null, fs = 1e18;
    for (const c of o.contacts) {
      if (c.kind === "drone") continue; // mbt guns pass under drones; scouts handle them individually
      let nearest = 1e18;
      for (const u of alive) nearest = Math.min(nearest, dist(u.x, u.y, c.x, c.y) / FP);
      const s = (c.hpFrac / FP) * 40 + nearest * 0.8 + (c.kind === "scout" ? -4 : 0);
      if (s < fs) { fs = s; focus = c; }
    }
    for (const u of alive) {
      const spec = rules.units[u.kind];
      const order = { id: u.id };
      // pick this unit's target
      let target = focus;
      if (u.kind === "scout") {
        // scouts prefer drones and weak/near contacts
        let bs = 1e18;
        for (const c of o.contacts) {
          const d = dist(u.x, u.y, c.x, c.y) / FP;
          if (d > 34) continue;
          const s = (c.hpFrac / FP) * 30 + d - (c.kind === "drone" ? 25 : 0);
          if (s < bs) { bs = s; target = c; }
        }
      }
      if (target && u.kind === "mbt" && target.kind === "drone") target = null;
      const tDist = target ? dist(u.x, u.y, target.x, target.y) / FP : 1e9;
      const maxR = spec.gun.maxRange / FP;
      const idealLo = u.kind === "mbt" ? 19 : u.kind === "artillery" ? 24 : u.kind === "missile" ? 18 : 10, idealHi = u.kind === "mbt" ? 27 : u.kind === "artillery" ? 48 : u.kind === "missile" ? 34 : 15.5;

      // artillery dodge overrides everything
      let dodging = false;
      for (const inc of o.incoming || []) {
        if (inc.ticks <= 25 && dist(u.x, u.y, inc.x, inc.y) / FP < 4.5) {
          const a = angleTo(inc.x, inc.y, u.x, u.y) + 1024; // perpendicular-ish escape
          const rad = (a / FULL) * 2 * Math.PI;
          if (o.canMove) drive(order, u, u.x + Math.cos(rad) * FP * 8, u.y + Math.sin(rad) * FP * 8, false);
          dodging = true; break;
        }
      }
      if (!dodging && o.canMove) {
        if (o.tick < (blockedUntil[u.id] || 0)) {
          order.throttle = -FP; order.steer = FP;
        } else if (u.ammo === 0 && spawn[u.id]) {
          drive(order, u, spawn[u.id][0], spawn[u.id][1], false); // resupply run
        } else if (target && tDist <= maxR + 6) {
          if (tDist > idealHi) {
            drive(order, u, target.x, target.y, false); // close to band
          } else if (tDist < idealLo - 4) {
            face(order, u, target.x, target.y);
            order.throttle = -FP; // reverse away, front armour to enemy
          } else if (u.reload <= 12) {
            face(order, u, target.x, target.y);
            order.throttle = 0; // halt: zero dispersion for the shot
          } else {
            // reloading inside band: slow strafe toward objective, keep facing enemy
            const ob = (o.objectives || [])[home[u.id]];
            if (ob && dist(u.x, u.y, ob.x, ob.y) / FP > (ob.radius / FP) * 0.8) drive(order, u, ob.x, ob.y, false);
            else { face(order, u, target.x, target.y); order.throttle = 0; }
          }
        } else {
          const ob = (o.objectives || [])[home[u.id]];
          if (ob) {
            const dOb = dist(u.x, u.y, ob.x, ob.y) / FP, rOb = ob.radius / FP;
            if (dOb > rOb * 0.55) drive(order, u, ob.x, ob.y, false);
            else {
              // hold: sit inside, face the likeliest enemy approach (last seen / map centre)
              let fx = map.width * FP / 2, fy = map.height * FP / 2, freshest = -1;
              for (const id in lastSeen) { const ls = lastSeen[id]; if (ls.tick > freshest) { freshest = ls.tick; fx = ls.x; fy = ls.y; } }
              face(order, u, fx, fy); order.throttle = 0;
            }
          }
        }
      }
      if (u.blocked) blockedUntil[u.id] = o.tick + 8;
      // ---- weapons: lead the target, fire halted when possible ----
      if (target && spec.gun.mode === "indirect") {
        const flight = 40 + tDist; // ~2s + 0.05s/tile in ticks
        const vRad = (target.heading / FULL) * 2 * Math.PI;
        const px = target.x + Math.cos(vRad) * target.speed * flight;
        const py = target.y + Math.sin(vRad) * target.speed * flight;
        if (u.reload === 0 && u.ammo !== 0 && tDist >= spec.gun.minRange / FP && tDist <= maxR) order.fire = [Math.round(px), Math.round(py)];
        else if (u.reload2 === 0 && tDist <= 8) order.fire = true;
      } else if (target && u.kind === "missile") {
        order.target = target.id;
        if (u.reload === 0 && u.ammo !== 0 && u.lockTarget === target.id && (u.lockTicks || 0) >= (spec.gun.lockTicks || 40) && tDist >= 6 && tDist <= maxR) order.fire = true;
      } else if (target && spec.gun.mode === "direct") {
        const shellSpeed = spec.gun.shellSpeed || FP; // FP tiles/tick
        const flightTicks = (tDist * FP) / shellSpeed;
        const vRad = (target.heading / FULL) * 2 * Math.PI;
        const px = target.x + Math.cos(vRad) * target.speed * flightTicks;
        const py = target.y + Math.sin(vRad) * target.speed * flightTicks;
        order.aimAt = [Math.round(px), Math.round(py)];
        const aimed = Math.abs(angDiff(u.turret, angleTo(u.x, u.y, px, py))) <= spec.gun.aimTolerance;
        const halted = Math.abs(u.speed) < FP * 0.02;
        if (u.reload === 0 && aimed && tDist <= maxR && (halted || tDist < idealLo)) order.fire = true;
      }
      orders.push(order);
    }
    return { units: orders };
  },
};
