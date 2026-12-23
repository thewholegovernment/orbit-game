'use strict';
// World units are CSS pixels at reference width. Positive Y points up.
const C = {
  dt: 1 / 120,
  startRadius: 94,
  speed: 129,
  maxSpeed: 365,
  gravity: 15,
  range: 163,
  minRange: 128,
  acceleration: 24,
  close: 17,
  maxTurn: 3.85,
  cooldown: 1.45,
  startAngle: -1.03,
  row: 211,
  driftLimit: 1.7,
  decay: { openingGrace: 3, grace: 2.2, blend: 0.65, pull: 7, acceleration: 2.5, boost: 6, warn: 1.4 },
  debris: { firstRow: 5, radius: 7, orbit: 72, speed: 0.8, maxSpeed: 1.35 },
  camera: { follow: 4, lead: 0.32, zoom: 0.24, width: 410, height: 725 },
  unlock: {
    small: 650,
    strong: 1350,
    moving: 2150,
    binary: 3200,
    repel: 4350,
    unstable: 5500,
    tight: 6600,
  },
  points: { transfer: 40, close: 80, fast: 35, long: 45, skip: 30, streak: 5, window: 3.8 },
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  length2 = Math.hypot;
const dist = (p, b) => length2(b.x - p.x, b.y - p.y);
const tau = Math.PI * 2;
class Run {
  constructor(random = Math.random, event = () => {}) {
    this.random = random;
    this.event = event;
    this.t = 0;
    this.peak = 0;
    this.bonus = 0;
    this.last = 0;
    this.lastTime = 0;
    this.streak = 0;
    this.best = 0;
    this.bodies = [];
    this.row = 0;
    this.mid = 0;
    this.height = 0;
    const a = C.startAngle;
    this.p = {
      x: C.startRadius * Math.cos(a),
      y: C.startRadius * Math.sin(a),
      vx: -C.speed * Math.sin(a),
      vy: C.speed * Math.cos(a),
    };
    this.anchor = this.add(0, 0, 29);
    this.anchor.range = 173;
    this.lock = { b: this.anchor, dir: 1, r: C.startRadius, age: 0 };
    this.empty = 0;
    this.held = true;
    this.generate();
  }
  get score() {
    return Math.floor(this.peak / 5) + this.bonus;
  }
  add(x, y, r, type = 'normal', strength = 1) {
    const b = {
      x,
      y,
      x0: x,
      y0: y,
      r,
      type,
      strength,
      row: this.row,
      range: Math.max(C.minRange, C.range - y / 175) * Math.sqrt(strength),
    };
    this.bodies.push(b);
    return b;
  }
  generate() {
    const u = C.unlock,
      rand = this.random;
    while (this.height < this.peak + 1150) {
      this.row++;
      this.height += this.row === 1 ? 218 : C.row + (rand() - 0.5) * 38;
      const y = this.height,
        n = this.row;
      this.mid += n < 3 ? 0 : (rand() - 0.5) * 94;
      const side = n % 2 ? 1 : -1;
      const x = this.mid + side * (n === 1 ? 19 : 38 + rand() * 44);
      const r = y < u.small ? 27 : 16 + rand() * 13;
      const g = y < u.strong ? 1 : 0.88 + rand() * 0.29;
      if (y > u.binary && n % 7 === 3) {
        for (const sign of [-1, 1]) {
          const b = this.add(this.mid, y, 19, 'binary');
          b.phase = sign > 0 ? 0 : Math.PI;
          b.amplitude = 69;
        }
      } else {
        let type = 'normal';
        if (y > u.unstable && n % 6 === 4) type = 'unstable';
        else if (y > u.moving && n % 4 === 0) type = 'moving';
        const b = this.add(x, y, r, type, g);
        if (type === 'moving') b.amplitude = 31;
        // Introduce debris on a side route, then on the main route with a clear alternative.
        const interval = y < u.binary ? 4 : 2;
        const debrisRow =
          type === 'normal' && n >= C.debris.firstRow && (n - C.debris.firstRow) % interval === 0;
        if (n > 1 && (rand() < 0.54 || debrisRow || type === 'unstable' || y > u.tight)) {
          const offset = y > u.tight ? 124 + rand() * 34 : 171 + rand() * 29;
          const other = this.add(x - side * offset, y + rand() * 40 - 20, y < u.small ? 23 : 16, 'normal', 1.1);
          if (debrisRow) {
            const host = n === C.debris.firstRow ? other : b;
            const rate = Math.min(C.debris.maxSpeed, C.debris.speed + y / 12000);
            host.debris = { phase: (x + y) % tau, rate: n % 3 === 0 ? -rate : rate };
            this.moveDebris(host);
          }
        }
        if (y > u.repel && n % 5 === 2) this.add(x + side * 112, y + 72, 17, 'repel');
      }
    }
  }
  moveDebris(b) {
    const rock = b.debris;
    const angle = rock.phase + this.t * rock.rate;
    rock.x = b.x + C.debris.orbit * Math.cos(angle);
    rock.y = b.y + C.debris.orbit * Math.sin(angle);
  }
  // Add an outside lane if a rising trajectory would leave the generated corridor.
  extend() {
    const p = this.p;
    if (p.vy < 65) return;
    const dy = Math.max(205 + Math.max(0, p.vy - 180) * 0.35, this.released.y - p.y + 178);
    const x = p.x + clamp(p.vx / p.vy, -1, 1) * dy,
      y = p.y + dy;
    if (this.bodies.some((b) => b.type !== 'repel' && dist({ x, y }, b) < b.range * 0.85)) return;
    const side = x > this.mid ? 1 : -1;
    const bx = x + side * 63;
    if (this.bodies.every((b) => dist({ x: bx, y }, b) > 145)) {
      const b = this.add(bx, y, 22);
      b.row = Math.round(y / C.row);
      b.appeared = this.t;
      this.mid += clamp(x - this.mid, -140, 140);
    }
  }
  target() {
    let best = null,
      nearest = Infinity;
    for (const b of this.bodies) {
      if (
        b.type === 'repel' ||
        b.gone ||
        (b === this.released && this.t - this.releaseTime < C.cooldown)
      )
        continue;
      const d = dist(b, this.p);
      const receding = (this.p.x - b.x) * this.p.vx + (this.p.y - b.y) * this.p.vy > 0;
      if (receding && b.y0 <= this.last && this.p.y > b.y && this.p.vy > 0) continue;
      if (d <= b.range && d < nearest) {
        nearest = d;
        best = b;
      }
    }
    return best;
  }
  hold() {
    this.held = true;
    const b = this.target();
    if (!this.lock && b) this.capture(b);
  }
  capture(b) {
    const p = this.p,
      x = p.x - b.x,
      y = p.y - b.y,
      d = dist(p, b),
      s = length2(p.vx, p.vy);
    const impact = (x * p.vy - y * p.vx) / s;
    // Glancing approaches retain a wide orbit. Steep dives can hit the core.
    const r = clamp(Math.abs(impact) * 0.73 + 16, b.r + 9, b.range * 0.63);
    this.lock = { b, r, dir: impact < 0 ? -1 : 1, age: 0 };
    b.flash = this.t;
    if (b.type === 'unstable') b.fuse ??= this.t + 2.9;
    this.event('capture', b);
    if (b.y0 > this.last + 90 && !b.scored) {
      const gap = b.y0 - this.last,
        q = C.points;
      this.streak = this.t - this.lastTime < q.window ? this.streak + 1 : 1;
      this.best = Math.max(this.best, this.streak);
      const skip = Math.max(0, Math.round(gap / C.row) - 1);
      const points =
        q.transfer * Math.min(q.streak, this.streak) +
        (s > 205 ? q.fast : 0) +
        (gap > 300 ? q.long : 0) +
        q.skip * skip;
      this.bonus += points;
      b.scored = true;
      this.last = b.y0;
      this.lastTime = this.t;
      this.event('transfer', b, points);
    }
  }
  release() {
    this.held = false;
    if (!this.lock) return;
    this.released = this.lock.b;
    this.releaseTime = this.t;
    this.lock = null;
    this.extend();
    this.event('release', this.released);
  }
  die(reason) {
    this.dead = reason;
    this.event('death');
  }
  tick() {
    if (this.dead) return;
    const h = C.dt,
      p = this.p;
    this.t += h;
    for (const b of this.bodies) {
      if (b.debris) this.moveDebris(b);
      if (b.type === 'moving') b.x = b.x0 + Math.sin(this.t * 0.78) * b.amplitude;
      if (b.type === 'binary') {
        b.x = b.x0 + Math.cos(this.t * 0.49 + b.phase) * b.amplitude;
        b.y = b.y0 + Math.sin(this.t * 0.49 + b.phase) * b.amplitude;
      }
      if (b.fuse && this.t >= b.fuse && !b.gone) {
        b.gone = true;
        this.event('collapse', b);
        if (this.lock?.b === b) {
          this.release();
          this.held = true;
        }
      }
      if (b.type === 'repel') {
        const d = dist(p, b),
          f = (h * Math.max(0, 1 - d / 117) * 680) / Math.max(d, 1);
        p.vx += (p.x - b.x) * f;
        p.vy += (p.y - b.y) * f;
      }
    }
    const freeSpeed = length2(p.vx, p.vy);
    if (freeSpeed > C.maxSpeed) {
      p.vx *= C.maxSpeed / freeSpeed;
      p.vy *= C.maxSpeed / freeSpeed;
    }
    if (this.held && !this.lock) this.hold();
    if (this.lock) {
      const l = this.lock,
        b = l.b,
        d = dist(p, b),
        x = (p.x - b.x) / d,
        y = (p.y - b.y) / d;
      l.age += h;
      const decay = C.decay;
      l.decay = Math.max(0, l.age - (b === this.anchor ? decay.openingGrace : decay.grace));
      const blend = Math.min(1, l.decay / decay.blend);
      const speed = length2(p.vx, p.vy);
      const close = clamp(1 - (d - b.r) / 55, 0, 1);
      const boost = C.acceleration * (0.55 + close * 2.8) * b.strength * Math.max(0, 1 - l.age / 2);
      const s = Math.min(C.maxSpeed, speed + h * (boost + blend * decay.boost * (1 + close)));
      // Steer by changing heading only. Spring toward the target radius,
      // limiting turn rate so a head-on dive still carries through.
      const radius = Math.max(l.r, Math.min(s / C.maxTurn, b.range * 0.74));
      const radial = clamp((radius - d) * 3.6, -s * 0.72, s * 0.8);
      const tangent = Math.sqrt(s * s - radial * radial) * l.dir;
      const goal = Math.atan2(y * radial + x * tangent, x * radial - y * tangent);
      const angle = Math.atan2(p.vy, p.vx);
      const diff = Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle));
      const max = h * clamp(6.6 * b.strength + speed / 66, 7, 13);
      let next = angle + clamp(diff * C.gravity * h * b.strength, -max, max);
      if (blend > 0) {
        // Ease toward an inward spiral at the current speed. Include the centre's
        // motion and compensate for the outward drift of a straight simulation step.
        const pull = decay.pull + decay.acceleration * l.decay;
        const inward = (l.distance - d) / h - pull;
        const vr = clamp(inward - (h * (s * s - inward * inward)) / (2 * d), -s, s);
        const spiral = Math.atan2(y, x) + l.dir * Math.acos(vr / s);
        next += blend * Math.atan2(Math.sin(spiral - next), Math.cos(spiral - next));
        if (!l.warning && d - b.r - 4 < pull * decay.warn) {
          l.warning = true;
          this.event('warning', b);
        }
      }
      p.vx = s * Math.cos(next);
      p.vy = s * Math.sin(next);
    }
    p.x += p.vx * h;
    p.y += p.vy * h;
    this.peak = Math.max(this.peak, p.y);
    let near = false;
    for (const b of this.bodies) {
      if (b.gone) continue;
      const d = dist(b, p),
        gap = d - b.r - 4;
      if (gap <= 0) return this.die(this.lock?.b === b && this.lock.decay ? 'Orbit decayed' : 'Core impact');
      if (b.debris && dist(p, b.debris) <= C.debris.radius + 4) return this.die('Debris impact');
      if (this.lock?.b === b) this.lock.distance = d;
      if (d <= b.range + 35 && b.type !== 'repel') near = true;
      // Award a near miss only on the way out, after clearing the core.
      if (gap < C.close && !b.close && b.y0 >= this.last && b !== this.anchor) b.skimming = true;
      if (b.skimming && gap >= C.close && !b.close) {
        b.close = true;
        this.bonus += C.points.close;
        this.event('close', b, C.points.close);
      }
    }
    this.empty = near ? 0 : this.empty + h;
    if (this.empty > C.driftLimit) {
      const s = length2(p.vx, p.vy);
      const ahead = this.bodies.some((b) => {
        const x = b.x - p.x,
          y = b.y - p.y;
        return (
          !b.gone &&
          b.type !== 'repel' &&
          x * p.vx + y * p.vy > 0 &&
          Math.abs(x * p.vy - y * p.vx) < b.range * s &&
          dist(b, p) < b.range + 1.25 * s
        );
      });
      if (!ahead) return this.die('Lost in space');
    }
    if (this.t - this.lastTime > C.points.window) this.streak = 0;
    if (this.height < this.peak + 1150) {
      this.bodies = this.bodies.filter((b) => !b.gone && b.y > this.peak - 1400);
      this.generate();
    }
  }
}
if (typeof module !== 'undefined') module.exports = { Run, C };
