/* =====================================================================
   Romantic Galaxy — vanilla JS
   1) Galaxy: ~11,000 particles, 3D projection, differential rotation
   2) Portrait: photo -> thousands of tiny horizontal text lines (Canvas)
   ===================================================================== */
'use strict';

/* ---------- Settings you can edit ---------- */
const CONFIG = {
  // Text that the portrait lines are "typed" with (repeats endlessly)
  loveText: 'i love you more than all the stars in the galaxy and every night i find you again among them ',
  stars: 9000,        // spiral particles
  arms: 3,            // spiral arms
  glow: 0.15,         // galaxy brightness: 1 = full, lower = softer
};

/* =====================================================================
   GALAXY
   ===================================================================== */
const gc = document.getElementById('galaxy');
const g = gc.getContext('2d');
let W, H, DPR, R;                       // canvas size, device ratio, galaxy radius (px)
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };   // eased mouse position, -1..1
let speed = 0.04, targetSpeed = 0.04;   // rotation speed (eased)
let spinning = false, pulse = 0;
let galaxyAlpha = 1, galaxyTarget = 1;   // galaxy fades out once the portrait has appeared

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 2;

// Pre-rendered soft glow sprite (cheap way to draw glowing stars)
function makeGlow(size, rgb) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), h = size / 2;
  const grd = x.createRadialGradient(h, h, 0, h, h, h);
  grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(.25, `rgba(${rgb},.45)`); grd.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = grd; x.fillRect(0, 0, size, size);
  return c;
}
const glowWhite = makeGlow(64, '255,255,255');
const glowBlue = makeGlow(64, '150,210,255');

let particles = [], dust = [], bg = [];

function buildGalaxy() {
  particles = []; dust = []; bg = [];
  for (let i = 0; i < CONFIG.stars; i++) {
    const bulge = Math.random() < 0.22;
    let r, a, y;
    if (bulge) {                                   // dense glowing core
      r = Math.abs(gauss()) * 0.22; a = rand(0, 6.283); y = gauss() * 0.12;
    } else {                                       // spiral arms
      r = 0.05 + Math.pow(Math.random(), 1.25) * 0.95;
      const arm = i % CONFIG.arms;
      a = arm * (6.283 / CONFIG.arms) + r * 5.2 + gauss() * (0.16 + r * 0.35);
      y = gauss() * 0.05 * (1.1 - r);
    }
    const blue = Math.random() < 0.55;
    particles.push({ r, a, y, blue, s: bulge ? rand(.5, 1.4) : rand(.4, 1.8), tw: rand(0, 6.283), bright: Math.random() < 0.035 });
  }
  for (let i = 0; i < 420; i++) {                  // cosmic dust clouds along the arms
    const r = 0.12 + Math.pow(Math.random(), 1.1) * 0.88, arm = i % CONFIG.arms;
    dust.push({ r, a: arm * (6.283 / CONFIG.arms) + r * 5.2 + gauss() * 0.3, y: gauss() * 0.04, s: rand(40, 130) });
  }
  for (let i = 0; i < 220; i++) bg.push({ x: Math.random(), y: Math.random(), z: rand(.2, 1), p: rand(0, 6.283), v: rand(.01, .05) });
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = gc.width = innerWidth * DPR; H = gc.height = innerHeight * DPR;
  R = Math.min(W, H * 1.15) * 0.5;
}

let rot = 0, last = performance.now(), shooters = [];

function frame(now) {
  const dt = Math.min((now - last) / 1000, .05); last = now;
  speed += (targetSpeed - speed) * Math.min(dt * 1.6, 1);       // smooth ease in/out
  pulse *= 0.96;
  galaxyAlpha += (galaxyTarget - galaxyAlpha) * Math.min(dt * 1.8, 1);
  const GA = galaxyAlpha * CONFIG.glow;
  rot += speed * dt;
  mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;

  g.globalCompositeOperation = 'source-over';
  // trails = motion blur; once the galaxy is gone, wipe the canvas fully so no faint ghost circle remains
  g.fillStyle = GA > .01 ? 'rgba(0,0,0,.30)' : '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';

  // floating background stars (parallax with mouse)
  for (const s of bg) {
    s.p += dt * 1.5; s.y -= s.v * dt * .1; if (s.y < 0) s.y = 1;
    const x = ((s.x * W) + mouse.x * -30 * s.z * DPR + W) % W, y = s.y * H + mouse.y * -30 * s.z * DPR;
    g.globalAlpha = (.35 + .65 * Math.abs(Math.sin(s.p))) * s.z;
    g.fillStyle = s.z > .7 ? '#fff' : '#a9dcff';
    g.fillRect(x, y, 1.4 * DPR * s.z, 1.4 * DPR * s.z);
  }

  // 3D transform: tilt + mouse-driven yaw
  const tilt = 1.05 + mouse.y * .35, yaw = mouse.x * .5;
  const ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = W / 2, cyy = H * 0.46, F = R * 2.2;

  const project = (r, a, y) => {
    // differential rotation: inner stars orbit faster (like a real galaxy)
    const ang = a + rot * (1.6 / Math.sqrt(r + .12));
    let x = Math.cos(ang) * r * R, z = Math.sin(ang) * r * R, yy = y * R;
    let x2 = x * cy + z * sy, z2 = -x * sy + z * cy;             // yaw
    let y3 = yy * ct - z2 * st, z3 = yy * st + z2 * ct;          // tilt
    const k = F / (F + z3);
    return [cx + x2 * k, cyy + y3 * k, k];
  };

  // dust: big dim blue blobs
  for (const d of GA > .01 ? dust : []) {
    const [x, y, k] = project(d.r, d.a, d.y);
    const sz = d.s * k * DPR;
    g.globalAlpha = (.035 + pulse * .02) * (1.1 - d.r * .6) * GA;
    g.drawImage(glowBlue, x - sz / 2, y - sz / 2, sz, sz);
  }

  // stars
  for (const p of GA > .01 ? particles : []) {
    const [x, y, k] = project(p.r, p.a, p.y);
    const tw = .65 + .35 * Math.sin(now * .003 + p.tw);
    const s = p.s * k * DPR;
    g.globalAlpha = Math.min(1, (.35 + (1 - p.r) * .5 + pulse * .3) * tw) * GA;
    if (p.bright) {                                              // occasional big glowing star
      const sz = s * 9; g.drawImage(p.blue ? glowBlue : glowWhite, x - sz / 2, y - sz / 2, sz, sz);
    } else {
      g.fillStyle = p.blue ? '#b5e1ff' : '#fff';
      g.fillRect(x, y, s * 1.6, s * 1.6);
    }
  }

  // bright core glow
  const [cx0, cy0] = project(0, 0, 0), cs = R * (.55 + pulse * .15);
  g.globalAlpha = (.55 + pulse * .25) * GA; g.drawImage(glowWhite, cx0 - cs / 2, cy0 - cs / 2, cs, cs);

  // occasional shooting star
  if (Math.random() < .004) shooters.push({ x: rand(0, W), y: rand(0, H * .4), vx: rand(500, 900) * DPR, vy: rand(200, 400) * DPR, life: 1 });
  shooters = shooters.filter(s => s.life > 0);
  for (const s of shooters) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.4;
    g.globalAlpha = s.life; g.strokeStyle = '#d6f0ff'; g.lineWidth = 1.5 * DPR;
    g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * .08, s.y - s.vy * .08); g.stroke();
  }
  g.globalAlpha = 1;
  requestAnimationFrame(frame);
}

/* ---------- Interaction ---------- */
const spinBtn = document.getElementById('spinBtn');
// Once the portrait is fully revealed the galaxy fades away, leaving the portrait on black
function hideGalaxy() {
  galaxyTarget = 0; spinning = false; targetSpeed = 0.04;
  spinBtn.textContent = 'Spin Galaxy'; spinBtn.classList.remove('active');
}
spinBtn.addEventListener('click', () => {
  galaxyTarget = 1;                                              // clicking again brings the galaxy back
  spinning = !spinning;
  targetSpeed = spinning ? 1.1 : 0.04;
  if (spinning) pulse = 1;                                       // light burst on start
  if (!stageEl.classList.contains('shown')) {                    // first spin: reveal portrait
    stageEl.classList.add('shown'); portraitEl.classList.add('revealed');
    setTimeout(hideGalaxy, 4500);                                // after the 4s reveal, remove the galaxy
  }
  spinBtn.textContent = spinning ? 'Slow Down' : 'Spin Galaxy';
  spinBtn.classList.toggle('active', spinning);
});

const portraitEl = document.getElementById('portrait');
function onMove(x, y) {
  mouse.tx = (x / innerWidth) * 2 - 1; mouse.ty = (y / innerHeight) * 2 - 1;
  portraitEl.style.transform = `perspective(900px) rotateY(${mouse.tx * 6}deg) rotateX(${-mouse.ty * 5}deg)`;
}
addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
addEventListener('touchmove', e => onMove(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
addEventListener('resize', resize);

/* =====================================================================
   PORTRAIT: photo -> tiny horizontal lines of text
   (Done 100% client-side with Canvas, so no external API is needed.)
   ===================================================================== */
const pc = document.getElementById('portraitCanvas');
const stageEl = document.querySelector('.stage');

function renderPortrait(img) {
  const VW = 720, VH = Math.round(VW * img.height / img.width), SS = 2;  // virtual size, supersample
  pc.width = VW * SS; pc.height = VH * SS;
  const ctx = pc.getContext('2d');

  // 1) Sample the photo at the virtual resolution
  const off = document.createElement('canvas'); off.width = VW; off.height = VH;
  const o = off.getContext('2d', { willReadFrequently: true });
  o.drawImage(img, 0, 0, VW, VH);
  const px = o.getImageData(0, 0, VW, VH).data;

  // 2) Auto-levels: stretch the 4%..98% luminance range so the face pops
  const lum = new Float32Array(VW * VH), hist = new Uint32Array(256);
  for (let i = 0; i < lum.length; i++) {
    const l = .299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2];
    lum[i] = l; hist[l | 0]++;
  }
  let acc = 0, lo = 0, hi = 255;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc < lum.length * .04) lo = i; if (acc < lum.length * .98) hi = i; }

  // 3) Draw the lines of text
  ctx.scale(SS, SS); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  const LH = 3.3;                                                 // line height
  ctx.font = `bold ${LH * 1.15}px Arial, sans-serif`; ctx.textBaseline = 'middle';
  let ti = 0;
  for (let y = LH / 2; y < VH; y += LH) {
    let x = 2;
    while (x < VW - 2) {
      const ch = CONFIG.loveText[ti++ % CONFIG.loveText.length];
      const w = ctx.measureText(ch).width + .35;
      // brightness at this character's centre
      const sx = Math.min(VW - 1, (x + w / 2) | 0), sy = Math.min(VH - 1, y | 0);
      let v = Math.min(1, Math.max(0, (lum[sy * VW + sx] - lo) / (hi - lo)));
      v = Math.pow(v, .9);
      // soft vignette: keeps the person bright, melts the room into darkness
      const dx = (sx / VW - .52) / .52, dy = (sy / VH - .5) / .58, d = Math.sqrt(dx * dx + dy * dy);
      v *= .02 + .98 * Math.max(0, Math.min(1, (1.05 - d) / .4));
      v *= Math.min(1, (Math.min(sx, VW - sx, sy, VH - sy)) / 40);  // fade at frame edges
      if (v > .04 && ch !== ' ') {
        // white highlights, light-blue mid-tones
        ctx.fillStyle = `rgba(${(165 + 90 * v) | 0},${(210 + 45 * v) | 0},255,${Math.min(1, v * 1.15).toFixed(2)})`;
        ctx.fillText(ch, x, y);
      }
      x += w;
    }
  }
  // Hidden until "Spin Galaxy" is clicked; if already shown (photo changed), replay the reveal
  portraitEl.classList.remove('revealed');
  if (stageEl.classList.contains('shown')) { void portraitEl.offsetWidth; portraitEl.classList.add('revealed'); }
}

function loadPortrait(src) {
  const img = new Image();
  img.onload = () => renderPortrait(img);
  img.src = src;
}

/* Upload another photo (e.g. one with open eyes). Uploaded files are same-origin
   blobs, so canvas pixel reading works even when opening index.html from disk. */
const photoInput = document.getElementById('photoInput');
document.getElementById('photoBtn').addEventListener('click', () => photoInput.click());
photoInput.addEventListener('change', e => {
  const f = e.target.files[0]; if (f) loadPortrait(URL.createObjectURL(f));
});

/* ---------- Start ---------- */
resize(); buildGalaxy(); requestAnimationFrame(frame);
document.fonts.ready.then(() => loadPortrait(DEFAULT_PHOTO));
// Coming from the hearts page (index.html → Spin Galaxy): start spinning right away
if (new URLSearchParams(location.search).has('spin')) setTimeout(() => spinBtn.click(), 900);

const DEFAULT_PHOTO = 'photos.jpeg';