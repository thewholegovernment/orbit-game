const test = require('node:test');
const assert = require('node:assert/strict');
const { Run, C } = require('../physics');

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function advance(game, seconds) {
  for (let i = 0; i < Math.round(seconds / C.dt) && !game.dead; i++) game.tick();
}

test('release preserves velocity and capture never teleports', () => {
  const game = new Run(seeded(1));
  advance(game, 0.75);
  const before = { ...game.p };
  game.release();
  assert.deepEqual(game.p, before);
  advance(game, 0.7);
  const flight = { ...game.p };
  game.hold();
  assert.ok(game.lock);
  assert.deepEqual(game.p, flight);
  game.tick();
  assert.ok(Math.hypot(flight.x - game.p.x, flight.y - game.p.y) < 2);
});

test('first transfer allows a range of hold times and early re-holds', () => {
  for (let i = 0; i < 64; i++) {
    const game = new Run(seeded(i));
    advance(game, 0.5 + (i % 8) * 0.12);
    game.release();
    advance(game, 0.1 + Math.floor(i / 8) * 0.08);
    game.hold();
    advance(game, 1.8);
    assert.equal(game.best, 1);
    assert.equal(game.dead, undefined);
  }
});

test('holding builds speed, spirals inward, warns once and hits the actual rim', () => {
  const warnings = [];
  const game = new Run(seeded(1), (type) => {
    if (type === 'warning') warnings.push(game.t);
  });
  advance(game, C.decay.openingGrace);
  assert.ok(game.lock.distance >= C.startRadius);
  const score = game.score;
  advance(game, C.decay.blend);
  let previous = game.lock.distance;
  const speed = Math.hypot(game.p.vx, game.p.vy);
  for (let i = 0; i < 10 / C.dt && !game.dead; i++) {
    game.tick();
    const distance = Math.hypot(game.p.x, game.p.y);
    assert.ok(distance < previous);
    previous = distance;
  }
  assert.equal(game.dead, 'Orbit decayed');
  assert.ok(previous <= game.anchor.r + 4);
  assert.ok(Math.hypot(game.p.vx, game.p.vy) > speed);
  assert.equal(warnings.length, 1);
  assert.ok(game.t - warnings[0] > 1);
  assert.equal(game.score, score);
});

test('releasing a tight spiral keeps the launch velocity and cancels decay', () => {
  const game = new Run(seeded(1));
  advance(game, 7);
  assert.ok(game.lock.warning);
  const { x, y, vx, vy } = game.p;
  game.release();
  advance(game, 0.5);
  assert.equal(game.dead, undefined);
  assert.equal(game.lock, null);
  assert.ok(Math.abs(game.p.x - x - vx * 0.5) < 1e-8);
  assert.ok(Math.abs(game.p.y - y - vy * 0.5) < 1e-8);
});

test('even a maximum-speed orbit decays into the core', () => {
  const game = new Run(seeded(2));
  game.p = { x: C.startRadius, y: 0, vx: 0, vy: C.maxSpeed };
  advance(game, 15);
  assert.equal(game.dead, 'Orbit decayed');
});

test('each debris field has an alternate route and a rotating fragment', () => {
  const game = new Run(seeded(2));
  game.peak = 8000;
  game.generate();
  const hosts = game.bodies.filter((b) => b.debris);
  assert.ok(hosts.length > 1);
  assert.equal(hosts[0].row, C.debris.firstRow);
  for (const host of hosts) {
    assert.ok(game.bodies.some((b) => b.row === host.row && b.type === 'normal' && !b.debris));
  }
  const host = hosts[0];
  const rock = host.debris;
  const { x, y } = rock;
  advance(game, 0.5);
  assert.ok(Math.hypot(x - rock.x, y - rock.y) > 10);
  assert.ok(Math.abs(Math.hypot(host.x - rock.x, host.y - rock.y) - C.debris.orbit) < 1e-8);
});

test('crossing the track is safe unless the fragment is there', () => {
  for (const phase of [0, Math.PI]) {
    const game = new Run(seeded(1));
    game.release();
    const host = game.bodies.find((b) => b.debris);
    host.debris.phase = phase - host.debris.rate * 0.2;
    game.p = { x: host.x + C.debris.orbit + 30, y: host.y, vx: -150, vy: 0 };
    advance(game, 0.3);
    assert.equal(game.dead, phase === 0 ? 'Debris impact' : undefined);
  }
});

test('dropping below an earlier peak allows recovery', () => {
  const game = new Run(seeded(1));
  game.peak = 850;
  advance(game, 1);
  assert.equal(game.dead, undefined);
  assert.equal(game.lock.b, game.anchor);
});

test('a collision earns no near-miss bonus, a clean skim earns it once', () => {
  for (const offset of [0, 40]) {
    const game = new Run();
    game.release();
    game.p = { x: 19 + offset, y: 120, vx: 0, vy: 130 };
    advance(game, 1.4);
    assert.equal(game.bonus, offset ? C.points.close : 0);
    assert.equal(game.dead, offset ? undefined : 'Core impact');
  }
});

test('backtracking cannot farm transfers', () => {
  const game = new Run();
  const first = game.bodies[1];
  game.capture(first);
  const bonus = game.bonus;
  game.capture(game.anchor);
  game.capture(first);
  assert.ok(bonus > 0);
  assert.equal(game.bonus, bonus);
  assert.equal(game.best, 1);
});

test('sideways drift and unstable fields resolve', () => {
  const game = new Run();
  game.release();
  game.bodies = [game.anchor];
  game.p = { x: 90, y: 0, vx: 145, vy: 0 };
  advance(game, 4);
  assert.equal(game.dead, 'Lost in space');
  const other = new Run();
  other.anchor.type = 'unstable';
  other.capture(other.anchor);
  advance(other, 3);
  assert.ok(other.anchor.gone);
  assert.notEqual(other.lock?.b, other.anchor);
});

test('timed upward launches chain across seeded layouts at increasing speed', () => {
  let topSpeed = 0,
    longest = 0;
  const types = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const game = new Run(seeded(seed));
    let holdAt = 0;
    for (let i = 0; i < 12000 && !game.dead; i++) {
      const { vx, vy } = game.p;
      if (game.lock && game.lock.age > 0.19 && Math.abs(Math.atan2(vx, vy)) < 0.046) {
        game.release();
        holdAt = game.t + 0.24;
      } else if (!game.held && game.t > holdAt) game.hold();
      game.tick();
      topSpeed = Math.max(topSpeed, Math.hypot(vx, vy));
      assert.ok(Number.isFinite(game.p.y));
      if (i % 100 === 0) game.bodies.forEach((b) => types.add(b.type));
    }
    assert.ok(game.peak > 1500, 'seed ' + seed);
    longest = Math.max(longest, game.best);
  }
  assert.deepEqual(types, new Set(['normal', 'moving', 'binary', 'unstable', 'repel']));
  assert.ok(topSpeed > C.maxSpeed * 0.9 && topSpeed <= C.maxSpeed + 0.001);
  assert.ok(longest > 12);
});
