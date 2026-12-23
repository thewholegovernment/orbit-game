'use strict';
const $ = (s) => document.querySelector(s);
const canvas = $('canvas'),
  ctx = canvas.getContext('2d', { alpha: false });
let W,
  H,
  D,
  sky,
  stars = [],
  clock = 0,
  run,
  mode = 'intro',
  trail = [],
  fx = [],
  cam,
  particle,
  opening;
const gold = '#ffcb88',
  ice = '#9ce1ff',
  white = '#fff9ec';
let seed = 83723;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function layer(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
function glow(c, x, y, r, color, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.save();
  c.globalAlpha *= a;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
function dot(c, x, y, r, color, a = 1) {
  c.save();
  c.globalAlpha *= a;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
  c.restore();
}
function ring(x, y, r, color, a, width = 1, ry = r, start = 0, end = tau) {
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, start, end);
  ctx.stroke();
  ctx.restore();
}
function spark(c, x, y, r, col) {
  glow(c, x, y, r * 2, col, 0.19);
  dot(c, x, y, r * 0.23, white);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - r, y);
  c.lineTo(x - 0.5, y - 0.5);
  c.lineTo(x, y - r * 1.45);
  c.lineTo(x + 0.5, y - 0.5);
  c.lineTo(x + r, y);
  c.lineTo(x + 0.5, y + 0.5);
  c.lineTo(x, y + r * 1.45);
  c.lineTo(x - 0.5, y + 0.5);
  c.fill();
}
// A seeded, layered noise field is generated once on resize.
function makeSky() {
  seed = 48275;
  const c = layer(W, H),
    noise = layer(256, 256),
    im = noise.createImageData(256, 256);
  for (let i = 3; i < im.data.length; i += 4) im.data[i] = random() * 255;
  noise.putImageData(im, 0, 0);
  c.fillStyle = '#060910';
  c.fillRect(0, 0, W, H);
  glow(c, W * 0.35, H * 0.46, H * 0.74, '#19334e', 0.55);
  glow(c, W * 0.78, H * 0.51, H * 0.5, '#30243a', 0.28);
  c.save();
  c.translate(W / 2, H * 0.51);
  c.rotate(-0.36);
  c.scale(1, 0.25);
  glow(c, 0, 0, Math.max(W, H) * 0.76, '#355676', 0.52);
  glow(c, 0, 0, H * 0.62, '#b98353', 0.25);
  c.restore();
  for (let size of [1600, 760, 380, 128, 28, 256]) {
    c.globalAlpha = size === 256 ? 0.11 : 0.24;
    for (let x = 0; x < W; x += size)
      for (let y = 0; y < H; y += size) c.drawImage(noise.canvas, x, y, size, size);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < (W * H) / 350; i++) {
    const x = random() * W,
      y = random() * H;
    dot(
      c,
      x,
      y,
      0.15 + random() ** 3 * 0.84,
      random() < 0.25 ? gold : '#c7e4ff',
      0.09 + random() ** 3 * 0.69,
    );
  }
  stars = Array.from({ length: Math.ceil((W * H) / 4800) }, () => [
    random() * W,
    random() * H,
    random(),
    random(),
  ]);
  return c.canvas;
}
function resize() {
  W = innerWidth;
  H = innerHeight;
  D = Math.min(devicePixelRatio, 2);
  canvas.width = W * D;
  canvas.height = H * D;
  ctx.setTransform(D, 0, 0, D, 0, 0);
  sky = makeSky();
  makeHero();
}
function background() {
  ctx.drawImage(sky, 0, 0);
  for (const [a, b, k, j] of stars) {
    const x = (((a - (cam?.x || 0) * k * 0.22) % W) + W) % W;
    const y = (((b + (cam?.y || 0) * k * 0.32 + clock * (k + 0.25)) % H) + H) % H;
    ctx.globalAlpha = 0.57 + 0.31 * Math.sin(clock * 1.2 + 42 * j);
    if (k > 0.945) spark(ctx, x, y, 2 + 3 * j, j < 0.5 ? gold : ice);
    else dot(ctx, x, y, 0.42 + k * 0.81, j < 0.25 ? gold : '#cceaff');
  }
  ctx.globalAlpha = 1;
}
// Cached eclipse sprites keep gradients and fine corona detail off the frame loop.
const sprites = new Map();
function eclipse(col, size) {
  const key = col + size;
  if (sprites.has(key)) return sprites.get(key);
  const c = layer(size, size),
    r = size / 8;
  c.translate(4 * r, 4 * r);
  const g = c.createRadialGradient(0, 0, r * 0.96, 0, 0, 4 * r);
  for (const [t, alpha] of [
    [0, 'ff'],
    [0.016, 'b0'],
    [0.065, '58'],
    [0.18, '28'],
    [0.45, '0d'],
    [1, '00'],
  ])
    g.addColorStop(t, col + alpha);
  c.fillStyle = g;
  c.fillRect(-4 * r, -4 * r, 8 * r, 8 * r);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < (size > 400 ? 5500 : 360); i++) {
    const a = random() * tau,
      d = r * (1 + random() ** 3 * 0.69);
    dot(c, Math.cos(a) * d, Math.sin(a) * d, random() * r * 0.008, col, random() * 0.56);
  }
  for (let a of [-2.24, 0.81]) {
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    glow(c, x, y, r * 0.68, col, 0.45);
    glow(c, x, y, r * 0.24, white, 0.88);
  }
  c.globalCompositeOperation = 'source-over';
  const edge = c.createRadialGradient(0, 0, 0, 0, 0, r);
  edge.addColorStop(0, '#04060b');
  edge.addColorStop(0.77, '#060810');
  edge.addColorStop(0.955, '#0c0c12');
  edge.addColorStop(1, col + '66');
  dot(c, 0, 0, r, edge);
  c.strokeStyle = col;
  c.lineWidth = r * 0.026;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.stroke();
  c.strokeStyle = white;
  c.lineWidth = r * 0.015;
  c.stroke();
  for (let a of [-2.24, 0.81]) glow(c, Math.cos(a) * r, Math.sin(a) * r, r * 0.105, white, 0.94);
  sprites.set(key, c.canvas);
  return c.canvas;
}
let hero, major, minor, core;
const tilt = -0.38;
function makeHero() {
  major = Math.min(W * 0.46, H * 0.335);
  minor = major * 0.365;
  core = major * 0.218;
  const n = Math.ceil(major * 2.75),
    c = layer(n * D, n * D);
  c.scale(D, D);
  c.translate(n / 2, n / 2);
  c.rotate(tilt);
  for (let i = 0; i < 5200; i++) {
    const a = random() * tau,
      s = 1 + (random() - 0.5) * (0.04 + random() ** 3 * 0.55);
    dot(
      c,
      Math.cos(a) * major * s,
      Math.sin(a) * minor * s,
      random() ** 3 * 0.88 + 0.09,
      random() < 0.56 ? gold : white,
      random() ** 2 * 0.69,
    );
  }
  hero = c.canvas;
}
function heroFrame() {
  const x = W / 2,
    y = H * 0.507,
    m = major,
    r = core;
  ctx.save();
  ctx.translate(x, y);
  const size = hero.width / D;
  ctx.drawImage(hero, -size / 2, -size / 2, size, size);
  for (let k of [1.28, 1.38, 1.56, 2.04, 2.65]) ring(0, 0, r * k, gold, 0.21 / k, 0.75);
  ctx.setLineDash([1, 5]);
  ring(0, 0, r * 1.83, gold, 0.52, 1.5);
  ctx.setLineDash([]);
  ctx.drawImage(eclipse('#ffaf58', 1024), -4 * r, -4 * r, 8 * r, 8 * r);
  ctx.rotate(tilt);
  for (const k of [0.78, 0.94, 1, 1.085, 1.25]) {
    ring(0, 0, m * k, k === 1 ? white : gold, k === 1 ? 0.52 : 0.19, k === 1 ? 1 : 0.65, minor * k);
  }
  for (const [a, k] of [
    [3.51, 1.085],
    [1.39, 1.25],
    [5.23, 0.94],
    [2.52, 1],
  ]) {
    const u = a - clock * 0.028;
    spark(ctx, Math.cos(u) * m * k, Math.sin(u) * minor * k, k * 3.9, gold);
  }
  const a = 0.18 - clock * 0.57;
  const path = [];
  for (let i = 110; i >= 0; i--) {
    const b = a + i * 0.019;
    path.push({ x: Math.cos(b) * m, y: Math.sin(b) * minor });
  }
  const radius = Math.max(4, m * 0.025);
  lightTrail(path, radius, gold);
  const p = path.at(-1);
  playerStar(p.x, p.y, radius, gold);
  particle = {
    x: x + p.x * Math.cos(tilt) - p.y * Math.sin(tilt),
    y: y + p.x * Math.sin(tilt) + p.y * Math.cos(tilt),
  };
  ctx.restore();
}
// Space the light marks by distance so they stay separate through tight turns.
function lightTrail(path, r, col, speed = 0) {
  const spacing = 2.9 * r;
  let next = 4.8 * r,
    distance = 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = col;
  for (let i = path.length - 1; i > 0; i--) {
    const a = path[i],
      b = path[i - 1];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    while (next < distance + length) {
      const t = (next - distance) / length;
      const x = a.x + dx * t,
        y = a.y + dy * t;
      const half = (0.67 + speed * 0.25) * r / length;
      const alpha = ((i - t) / path.length) ** 1.2;
      ctx.beginPath();
      ctx.moveTo(x - dx * half, y - dy * half);
      ctx.lineTo(x + dx * half, y + dy * half);
      ctx.globalAlpha = alpha * 0.15;
      ctx.lineWidth = r * 1.45;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = r * 0.5;
      ctx.stroke();
      next += spacing;
    }
    distance += length;
  }
  ctx.restore();
}
function playerStar(x, y, r, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, 6, col, 0.3);
  glow(ctx, 0, 0, 2.6, col, 0.6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -3.25);
  for (let i = 0; i < 4; i++) {
    ctx.bezierCurveTo(0.5, -0.7, 0.7, -0.5, 3.25, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}
const audio = {
  muted: false,
  init() {
    if (this.muted || !window.AudioContext) return;
    if (this.ac) {
      this.ac.resume();
      return;
    }
    this.ac = new AudioContext();
    this.master = this.ac.createGain();
    this.master.connect(this.ac.destination);
    this.hum = this.ac.createOscillator();
    this.gain = this.ac.createGain();
    this.gain.gain.value = 0;
    this.hum.connect(this.gain).connect(this.master);
    this.hum.start();
  },
  note(f, to = f, d = 0.38, v = 0.14, type = 'sine') {
    if (!this.ac || this.muted) return;
    const t = this.ac.currentTime,
      o = this.ac.createOscillator(),
      g = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + d * 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(t + d);
  },
  update() {
    if (!this.ac) return;
    const p = run?.p,
      t = this.ac.currentTime,
      b = run?.lock?.b || run?.target();
    const proximity = b ? clamp(1 - dist(b, p) / b.range, 0, 1) : 0;
    this.gain.gain.setTargetAtTime(mode === 'play' ? 0.018 + proximity * 0.078 : 0, t, 0.08);
    if (p) this.hum.frequency.setTargetAtTime(49 + length2(p.vx, p.vy) * 0.24 + proximity * 50, t, 0.09);
  },
};
function event(type, b, n) {
  const note = (...args) => audio.note(...args);
  const burst = (color, count) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * tau,
        s = Math.random() * 95 + 25;
      fx.push({ x: run.p.x, y: run.p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, t: run.t });
    }
  };
  switch (type) {
    case 'capture':
      note(155, 293, 0.32);
      navigator.vibrate?.(9);
      break;
    case 'release':
      note(390, 785, 0.24, 0.086);
      break;
    case 'transfer': {
      const f = [294, 370, 440, 554, 659, 740, 880][(run.streak - 1) % 7];
      note(f, f, 0.88);
      note(f * 1.5, f * 1.5, 0.64, 0.047);
      burst(ice, 9);
      fx.push({
        x: b.x,
        y: b.y + b.r + 20,
        text: (run.streak > 1 ? '×' + Math.min(run.streak, C.points.streak) + '  ' : '') + '+' + n,
        t: run.t,
      });
      break;
    }
    case 'close':
      note(988, 1318, 0.48);
      burst(gold, 14);
      navigator.vibrate?.(17);
      fx.push({ x: b.x, y: b.y - b.r - 24, text: 'CLOSE  +' + n, t: run.t });
      break;
    case 'warning':
      note(330, 165, 0.45, 0.11, 'triangle');
      navigator.vibrate?.([10, 48, 10]);
      break;
    case 'collapse':
      note(190, 49, 0.47);
      break;
    case 'death':
      note(233, 38, 0.55, 0.22, 'triangle');
      note(139, 46, 0.7);
      navigator.vibrate?.([16, 24, 28]);
      finish();
      break;
  }
}
function read(key) {
  try {
    return localStorage.getItem('orbit.' + key);
  } catch {}
}
function write(key, v) {
  try {
    localStorage.setItem('orbit.' + key, v);
  } catch {}
}
let best = Number(read('best')) || 0,
  deathTime = 0;
$('#best b').textContent = best;
function start(retry = false) {
  audio.init();
  run = new Run(Math.random, event);
  mode = 'play';
  acc = 0;
  cam = { x: 0, y: 88, z: 1 };
  trail = [];
  fx = [];
  opening = !retry && particle ? { ...particle, r: core } : null;
  $('#overlay').hidden = $('#intro').hidden = true;
  $('#hint').textContent = 'Release to launch';
  $('#score').hidden = $('#pause').hidden = $('#hint').hidden = false;
  $('#score').textContent = '0';
  run.anchor.flash = 0;
  event('capture', run.anchor);
}
function finish() {
  mode = 'dead';
  deathTime = performance.now();
  best = Math.max(best, run.score);
  write('best', best);
  $('#best b').textContent = best;
  $('#score').hidden = $('#pause').hidden = $('#hint').hidden = true;
  $('#reason').textContent = run.dead;
  $('h2').textContent = run.score;
  $('#stats').hidden = false;
  document
    .querySelectorAll('#stats b')
    .forEach((e, i) => (e.textContent = [best, Math.floor(run.peak / 5) + ' m', run.best][i]));
  $('#action').textContent = 'Tap to retry';
  $('#overlay').hidden = false;
}
function pause() {
  if (mode !== 'play' && mode !== 'paused') return;
  const paused = mode === 'play';
  mode = paused ? 'paused' : 'play';
  $('#overlay').hidden = !paused;
  $('#pause').hidden = paused;
  $('#stats').hidden = true;
  $('#reason').textContent = 'ORBIT';
  $('h2').textContent = 'Paused';
  $('#action').textContent = 'Tap to resume';
  if (!paused) {
    audio.init();
    if (active === null && run.held) run.release();
  } else if (run.held) {
    $('#action').textContent = 'Hold to resume';
  }
}
function soundUI() {
  $('#waves').setAttribute('d', audio.muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14');
  $('#sound').setAttribute('aria-label', audio.muted ? 'Unmute' : 'Mute');
  $('#sound').title = (audio.muted ? 'Unmute' : 'Mute') + ' (M)';
}
audio.muted = read('mute') === '1';
soundUI();
$('#sound').onclick = () => {
  audio.muted = !audio.muted;
  write('mute', +audio.muted);
  soundUI();
  if (!audio.muted) audio.init();
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 1;
};
$('#pause').onclick = pause;
$('#full').hidden = !document.fullscreenEnabled;
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {}
};
let active = null;
function press(id) {
  if (active !== null) return;
  if (mode === 'dead' && performance.now() - deathTime < 180) return;
  active = id;
  if (mode === 'intro' || mode === 'dead') start(mode === 'dead');
  else if (mode === 'paused') {
    pause();
    if (!run.held) active = null;
  } else {
    run.hold();
    $('#hint').hidden = true;
  }
}
function up(id) {
  if (id !== active) return;
  active = null;
  if (mode === 'play') {
    run.release();
    const teach = run.released === run.anchor && run.best === 0 && run.t < 4;
    $('#hint').hidden = !teach;
    if (teach) $('#hint').textContent = 'Hold to capture';
  }
}
canvas.onpointerdown = (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  press(e.pointerId);
};
canvas.onpointerup = (e) => up(e.pointerId);
canvas.onpointercancel = (e) => up(e.pointerId);
canvas.oncontextmenu = (e) => e.preventDefault();
window.onkeydown = (e) => {
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'Enter'].includes(e.code)) {
    e.preventDefault();
    press('key');
  }
  if (e.code === 'KeyP' || e.code === 'Escape') pause();
  if (e.code === 'KeyM') $('#sound').click();
  if (e.code === 'KeyF') $('#full').click();
};
window.onkeyup = (e) => {
  if (['Space', 'ArrowUp', 'Enter'].includes(e.code)) up('key');
};
window.onblur = () => {
  active = null;
  if (mode === 'play') pause();
};
document.onvisibilitychange = () => {
  if (document.hidden) window.onblur();
};
function camera(h) {
  const p = run.p,
    c = C.camera,
    s = length2(p.vx, p.vy);
  const smooth = 1 - Math.exp(-h * c.follow);
  const x = run.lock ? run.lock.b.x * 0.62 + p.x * 0.38 : p.x + p.vx * c.lead;
  const y = p.y + 95 + Math.max(0, p.vy) * 0.15;
  cam.x += (x - cam.x) * smooth;
  cam.y += (y - cam.y) * smooth;
  cam.z += (1 - c.zoom * clamp((s - C.speed) / (C.maxSpeed - C.speed), 0, 1) - cam.z) * smooth * 0.45;
}
function drawDebris(x, y, rock, scale) {
  const orbit = C.debris.orbit * scale;
  const r = C.debris.radius * scale;
  const angle = Math.atan2(y - rock.y, rock.x - x);
  const direction = Math.sign(rock.rate);
  const coral = '#ff6953';
  ring(x, y, orbit, coral, 0.35, 0.9);
  // The bright arc trails the solid fragment, showing its direction of travel.
  for (let i = 0; i < 10; i++) {
    const a = angle + direction * i * 0.06;
    const b = a + direction * 0.061;
    ring(x, y, orbit, coral, 0.8 - i * 0.078, 2, orbit, Math.min(a, b), Math.max(a, b));
  }
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(angle - Math.PI / 2 * direction);
  glow(ctx, 0, 0, 3.5 * r, coral, 0.52);
  ctx.scale(r, r);
  ctx.beginPath();
  ctx.moveTo(1.18, 0);
  ctx.lineTo(0.17, -1);
  ctx.lineTo(-0.91, -0.52);
  ctx.lineTo(-0.73, 0.72);
  ctx.lineTo(0.28, 0.95);
  ctx.closePath();
  ctx.fillStyle = '#ff493c';
  ctx.fill();
  ctx.strokeStyle = '#ffcc99';
  ctx.lineWidth = 0.17;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.91, -0.52);
  ctx.lineTo(0.33, 0.12);
  ctx.lineTo(-0.73, 0.72);
  ctx.fillStyle = '#94243c';
  ctx.fill();
  ctx.restore();
}
function world() {
  const p = run.p,
    t = run.t,
    b = run.lock?.b || run.target(),
    s = length2(p.vx, p.vy);
  const z = Math.min(W / C.camera.width, H / C.camera.height) * cam.z;
  const k = opening ? Math.max(0, 1 - t / 0.47) ** 2 : 0;
  const X = (x) => W / 2 + (x - cam.x) * z,
    Y = (y) => H / 2 - (y - cam.y) * z;
  const px = X(p.x) * (1 - k) + (opening?.x || 0) * k,
    py = Y(p.y) * (1 - k) + (opening?.y || 0) * k;
  for (const a of run.bodies) {
    if (a.gone) continue;
    const home = a === run.anchor;
    const x = home ? X(a.x) * (1 - k) + W * 0.5 * k : X(a.x),
      y = home ? Y(a.y) * (1 - k) + H * 0.507 * k : Y(a.y);
    const r = home ? a.r * z * (1 - k) + (opening?.r || 0) * k : a.r * z,
      R = a.range * z;
    if (y < -R || y > H + R || x < -R || x > W + R) continue;
    const danger = a.type === 'repel' || a.type === 'unstable';
    const col = danger ? '#ff765e' : a === b || home ? gold : a.strength > 1.12 ? '#c9afff' : ice;
    const selected = a === b;
    ctx.save();
    ctx.globalAlpha = home ? 1 : (1 - k) * Math.min(1, (t - (a.appeared ?? -1)) / 0.2);
    if (a.type !== 'repel') {
      ctx.setLineDash(selected ? [3, 5] : [1.5, 6]);
      ring(x, y, R, col, selected ? 0.55 : 0.27, 1);
      ctx.setLineDash([]);
      if (selected) {
        ring(x, y, R, col, 0.21);
        const A = Math.atan2(py - y, px - x);
        ring(x, y, R, col, 0.92, 1.7, R, A - 0.14, A + 0.14);
        if (run.lock) {
          const orbit = Math.hypot(px - x, py - y);
          ring(x, y, orbit, col, 0.33, 0.85);
          if (run.lock.decay > 0) {
            const urgent = run.lock.warning;
            const pulse = (run.lock.decay * (urgent ? 2.2 : 1.1)) % 1;
            const tint = urgent ? '#ff5944' : '#ffab57';
            ring(x, y, orbit, tint, urgent ? 0.94 : 0.6, urgent ? 1.8 : 1.15);
            ring(x, y, orbit - (orbit - r) * pulse, tint, 0.7 * (1 - pulse), 1.2);
          }
        } else {
          ctx.setLineDash([2, 5]);
          ring(x, y, r * 1.65, col, 0.93, 1.4);
          ctx.setLineDash([]);
        }
      }
    }
    ring(x, y, r * 1.26, col, 0.46, 0.7);
    ring(x, y, r * 1.46, col, 0.18);
    ctx.drawImage(eclipse(col, 320), x - r * 4, y - r * 4, 8 * r, 8 * r);
    if (t - a.flash < 0.54)
      ring(x, y, r + ((R - r) * (t - a.flash)) / 0.54, col, 1 - (t - a.flash) / 0.54, 1.4);
    if (a.debris) {
      drawDebris(x, y, { x: X(a.debris.x), y: Y(a.debris.y), rate: a.debris.rate }, z);
    }
    if (a.type === 'unstable') {
      const f = a.fuse ? (a.fuse - t) / 2.9 : 1;
      ring(x, y, r * 1.6, col, 0.94, 2, r * 1.6, -Math.PI / 2, tau * f - Math.PI / 2);
      ctx.setLineDash([2, 3]);
      ring(x, y, r * 0.75, col, 0.88, 2);
      ctx.setLineDash([]);
    }
    if (a.type === 'repel') {
      const pulse = t % 1;
      ring(x, y, r + 42 * pulse, col, 1 - pulse);
      ctx.translate(x, y);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        ctx.rotate(tau / 8);
        ctx.beginPath();
        ctx.moveTo(r + 9, -3);
        ctx.lineTo(r + 13, 0);
        ctx.lineTo(r + 9, 3);
        ctx.stroke();
      }
    }
    if (a.type === 'moving' || a.type === 'binary') {
      for (const j of [-1, 1]) dot(ctx, x + j * (r + 7), y, 2, col);
    }
    ctx.restore();
  }
  const speed = clamp((s - C.speed) / 190, 0, 1);
  const radius = Math.max(3.6, 4.5 * z);
  const light = speed > 0.54 ? gold : ice;
  if (!k) {
    const path = trail.slice(-Math.floor(70 + speed * 18)).map((v) => ({ x: X(v.x), y: Y(v.y) }));
    path.push({ x: px, y: py });
    lightTrail(path, radius, light, speed);
  }
  if (run.lock) {
    for (let i = 2; i <= 12; i++) {
      const d = 9 * i * z;
      dot(ctx, px + (d * p.vx) / s, py - (d * p.vy) / s, 1.38 - i * 0.045, white, 0.87 - i * 0.059);
    }
  }
  playerStar(px, py, radius, light);
  fx = fx.filter((v) => t - v.t < 0.92);
  for (const v of fx) {
    const age = t - v.t;
    if (v.text) {
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = gold;
      ctx.fillText(v.text, X(v.x), Y(v.y) - age * 24);
      ctx.restore();
    } else dot(ctx, X(v.x + age * v.vx), Y(v.y + age * v.vy), 1.5, v.color, Math.max(0, 1 - age * 2));
  }
  if (run.empty > 0.48) {
    ctx.fillStyle = gold;
    ctx.font = '11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('OUT OF RANGE', W / 2, H * 0.81);
  }
  if ($('#score').textContent !== String(run.score)) $('#score').textContent = run.score;
}
let last = 0,
  acc = 0;
function frame(ms) {
  const delta = Math.min(0.066, (ms - last) / 1000);
  last = ms;
  if (mode === 'intro' || mode === 'play') clock += delta;
  if (mode === 'play') {
    acc += delta;
    while (acc >= C.dt && !run.dead) {
      run.tick();
      camera(C.dt);
      if (Math.round(run.t / C.dt) % 2 === 0) {
        trail.push({ x: run.p.x, y: run.p.y });
        if (trail.length > 90) trail.shift();
      }
      acc -= C.dt;
    }
    if (run.t > 4 || run.dead || run.best) $('#hint').hidden = true;
  }
  audio.update();
  if (mode !== 'paused' && !(mode === 'dead' && ms - deathTime > 120)) {
    background();
    if (mode === 'intro') heroFrame();
    else world();
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
