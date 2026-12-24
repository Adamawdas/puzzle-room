// What fills the screen when a puzzle is completed. Every effect is drawn by code on one canvas.
// Rewards for levels are listed in src/shared/extras.js (kind 'finish'), the rest is free.

const R = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const TAU = Math.PI * 2;
const COLOURS = ['#e9a84c', '#e05555', '#52c480', '#4da6ff', '#b47cff', '#f472b6', '#38bdf8', '#fb923c', '#a3e635', '#fde68a'];

function glow(g, x, y, r, color, alpha = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color); gr.addColorStop(1, 'transparent');
  g.globalAlpha = alpha; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}
/** Things that fall or rise across the screen; `draw` gets the canvas moved and turned to the thing. */
function drift(env, n, make, draw) {
  const list = many(n, () => ({ x: R(0, env.W), y: R(-env.H, -20), r: R(0, TAU), vr: R(-1.5, 1.5), ph: R(0, TAU), sway: R(10, 40), ...make() }));
  return (g, t, dt) => {
    for (const p of list) {
      p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.vy > 0 ? p.y < -40 : p.y > env.H + 40) continue;
      g.save(); g.translate(p.x + Math.sin(t * 1.3 + p.ph) * p.sway, p.y); g.rotate(p.r); draw(g, p, t); g.restore();
    }
  };
}
/** A jigsaw piece outline of about size s around the origin. */
function pieceShape(g, s) {
  const h = s / 2, k = s * 0.17;
  g.beginPath(); g.moveTo(-h, -h); g.lineTo(-k, -h); g.arc(0, -h - k * 0.7, k, Math.PI * 0.8, Math.PI * 0.2); g.lineTo(h, -h);
  g.lineTo(h, -k); g.arc(h + k * 0.7, 0, k, -Math.PI * 0.7, Math.PI * 0.7); g.lineTo(h, h);
  g.lineTo(k, h); g.arc(0, h - k * 0.7, k, Math.PI * 0.2, Math.PI * 0.8, true); g.lineTo(-h, h); g.closePath();
}

// id: [name, seconds, (env) => (g, t, dt) => void]. env: { W, H, cols }
export const FINISH_FX = {
  confetti: ['Confetti', 6, (env) => {
    const parts = many(220, () => ({ x: R(0, env.W), y: R(-env.H * 0.5, -20), vx: R(-90, 90), vy: R(120, 360), r: R(0, 3), vr: R(-9, 9), c: pick(env.cols), w: R(6, 12), h: R(4, 8) }));
    return (g, _t, dt) => {
      for (const p of parts) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.vy += 108 * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      }
    };
  }],
  petals: ['Falling petals', 9, (env) => drift(env, 110, () => ({ vy: R(90, 190), s: R(8, 17), c: pick(['#fbcfe8', '#f9a8d4', '#fecdd3', '#fff1f2']) }), (g, p, t) => {
    g.scale(1, 0.55 + 0.45 * Math.sin(t * 2 + p.ph)); g.fillStyle = p.c; g.globalAlpha = 0.9;
    g.beginPath(); g.moveTo(0, -p.s); g.bezierCurveTo(p.s, -p.s * 0.6, p.s * 0.7, p.s * 0.7, 0, p.s); g.bezierCurveTo(-p.s * 0.7, p.s * 0.7, -p.s, -p.s * 0.6, 0, -p.s); g.fill();
  })],
  snow: ['Quiet snowfall', 10, (env) => drift(env, 240, () => { const s = R(1.5, 6); return { vy: 60 + s * 26, s, vr: 0 }; }, (g, p) => { glow(g, 0, 0, p.s * 2, '#ffffff', 0.45 + p.s * 0.08); })],
  fireworks: ['Fireworks', 8, (env) => {
    const shells = many(13, (i) => {
      const c = pick(env.cols), n = 54, t0 = 0.2 + i * 0.5 + R(-0.1, 0.1);
      return { x: R(env.W * 0.12, env.W * 0.88), y: R(env.H * 0.12, env.H * 0.5), t0, c, c2: pick(env.cols), rays: many(n, (j) => ({ a: (j / n) * TAU + R(-0.06, 0.06), v: R(0.55, 1) })), size: R(130, 250) };
    });
    return (g, t) => {
      g.globalCompositeOperation = 'lighter';
      for (const s of shells) {
        const up = t - s.t0 + 0.55, a = t - s.t0;
        if (up > 0 && a < 0) { const k = up / 0.55; glow(g, s.x, env.H + (s.y - env.H) * (1 - (1 - k) ** 2), 9, '#fff3c4'); }
        if (a < 0 || a > 1.9) continue;
        const k = 1 - Math.exp(-a * 2.6), fade = Math.max(0, 1 - a / 1.9);
        if (a < 0.14) glow(g, s.x, s.y, s.size * 0.9, s.c, 0.55);
        g.lineCap = 'round';
        for (const r of s.rays) {
          const d = s.size * r.v * k, x = s.x + Math.cos(r.a) * d, y = s.y + Math.sin(r.a) * d + a * a * 46;
          g.strokeStyle = r.v > 0.8 ? s.c : s.c2; g.globalAlpha = fade; g.lineWidth = 2.4 * fade + 0.4;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(r.a) * 16 * fade, y - Math.sin(r.a) * 16 * fade - a * 5); g.stroke();
        }
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'source-over';
    };
  }],
  bubbles: ['Soap bubbles', 9, (env) => drift(env, 60, () => ({ y: env.H + R(20, env.H * 0.9), vy: -R(80, 190), s: R(12, 46), vr: 0, hue: R(0, 360) }), (g, p, t) => {
    const gr = g.createRadialGradient(-p.s * 0.3, -p.s * 0.3, p.s * 0.1, 0, 0, p.s), h = p.hue + t * 40;
    gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.75, `hsla(${h},90%,75%,.08)`); gr.addColorStop(0.95, `hsla(${h + 90},95%,75%,.5)`); gr.addColorStop(1, `hsla(${h + 160},95%,80%,.15)`);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, p.s, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-p.s * 0.42, -p.s * 0.45, p.s * 0.17, p.s * 0.09, -0.7, 0, TAU); g.fill();
  })],
  lanterns: ['Sky lanterns', 11, (env) => drift(env, 34, () => ({ y: env.H + R(20, env.H * 0.8), vy: -R(60, 130), s: R(14, 34), r: 0, vr: 0, sway: R(6, 18) }), (g, p, t) => {
    const f = 0.8 + 0.2 * Math.sin(t * 7 + p.ph);
    glow(g, 0, 0, p.s * 2.6, '#ff9d3c', 0.35 * f);
    const gr = g.createLinearGradient(0, -p.s, 0, p.s); gr.addColorStop(0, '#d9571f'); gr.addColorStop(0.6, '#ffab49'); gr.addColorStop(1, '#fff0b8');
    g.fillStyle = gr; g.globalAlpha = 0.95;
    g.beginPath(); g.moveTo(-p.s * 0.55, p.s); g.bezierCurveTo(-p.s, 0, -p.s * 0.8, -p.s, 0, -p.s); g.bezierCurveTo(p.s * 0.8, -p.s, p.s, 0, p.s * 0.55, p.s); g.closePath(); g.fill();
  })],
  meteors: ['Shooting stars', 8, (env) => {
    const sky = many(110, () => ({ x: R(0, env.W), y: R(0, env.H), s: R(0.6, 2), ph: R(0, TAU) }));
    const fall = many(48, () => ({ x: R(0, env.W * 1.4), y: R(-env.H * 0.3, env.H * 0.4), t0: R(0, 6.6), v: R(700, 1200), len: R(180, 380), c: pick(['#ffffff', '#bfdbfe', '#fde68a']) }));
    return (g, t) => {
      g.fillStyle = '#fff';
      for (const s of sky) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 3 + s.ph); g.fillRect(s.x, s.y, s.s, s.s); }
      g.lineCap = 'round';
      for (const m of fall) {
        const a = t - m.t0; if (a < 0 || a > 1) continue;
        const x = m.x - m.v * a * 0.8, y = m.y + m.v * a * 0.6, gr = g.createLinearGradient(x, y, x + m.len * 0.8, y - m.len * 0.6);
        gr.addColorStop(0, m.c); gr.addColorStop(1, 'transparent');
        g.globalAlpha = Math.sin(a * Math.PI); g.strokeStyle = gr; g.lineWidth = 3.4;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + m.len * 0.8, y - m.len * 0.6); g.stroke();
        glow(g, x, y, 16, m.c, g.globalAlpha);
      }
      g.globalAlpha = 1;
    };
  }],
  pieces: ['Rain of pieces', 8, (env) => drift(env, 90, () => ({ vy: R(150, 330), s: R(16, 38), c: pick(env.cols), sway: R(0, 16) }), (g, p) => {
    pieceShape(g, p.s); g.fillStyle = p.c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
  })],
  aurora: ['Northern lights', 11, (env) => {
    const bands = [['#34d399', 0.2, 0.9], ['#22d3ee', 0.28, 1.3], ['#a78bfa', 0.15, 0.7], ['#f472b6', 0.35, 1.1]].map(([c, y, v]) => ({ c, y, v, ph: R(0, TAU) }));
    return (g, t) => {
      g.globalCompositeOperation = 'lighter';
      const step = Math.max(10, Math.ceil(env.W / 130)), H = env.H * 0.42;
      for (const b of bands) for (let x = 0; x < env.W; x += step) {
        const w = Math.sin(x * 0.004 + t * b.v * 0.5 + b.ph) + 0.5 * Math.sin(x * 0.011 - t * b.v * 0.8);
        const y = env.H * b.y + w * env.H * 0.07, a = 0.13 + 0.11 * Math.sin(x * 0.02 + t * 1.7 + b.ph);
        const gr = g.createLinearGradient(0, y - H * 0.5, 0, y + H * 0.5);
        gr.addColorStop(0, 'transparent'); gr.addColorStop(0.65, b.c); gr.addColorStop(1, 'transparent');
        g.globalAlpha = Math.max(0, a); g.fillStyle = gr; g.fillRect(x, y - H * 0.5, step, H); // no overlap: it would show as stripes
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    };
  }],
  gold: ['Golden rain', 9, (env) => {
    const rain = drift(env, 170, () => ({ vy: R(150, 380), s: R(4, 10), sway: R(4, 20) }), (g, p, t) => {
      const w = Math.cos(t * 5 + p.ph); g.scale(w, 1);
      g.fillStyle = w > 0 ? '#fcd34d' : '#b45309'; g.beginPath(); g.arc(0, 0, p.s, 0, TAU); g.fill();
      g.strokeStyle = '#fff7d6'; g.lineWidth = 1; g.stroke();
    });
    const spark = many(40, () => ({ x: R(0, env.W), y: R(0, env.H), t0: R(0, 8) }));
    return (g, t, dt) => { rain(g, t, dt); for (const s of spark) { const a = t - s.t0; if (a > 0 && a < 0.7) glow(g, s.x, s.y, 26, '#fff3b0', Math.sin((a / 0.7) * Math.PI)); } };
  }],
  galaxy: ['Galaxy', 12, (env) => {
    const max = Math.hypot(env.W, env.H) * 0.55;
    const stars = many(900, (i) => { const d = Math.random() ** 0.7, arm = i % 3; return { d: d * max, a: arm * (TAU / 3) + d * 5 + R(-0.35, 0.35), s: R(0.7, 2.8), c: pick(['#ffffff', '#c4b5fd', '#93c5fd', '#f9a8d4', '#fde68a']) }; });
    return (g, t) => {
      const cx = env.W / 2, cy = env.H / 2, open = Math.min(1, t / 2.2), k = 1 - (1 - open) ** 3;
      g.globalCompositeOperation = 'lighter';
      glow(g, cx, cy, max * 0.4 * k, '#a78bfa', 0.5); glow(g, cx, cy, max * 0.16 * k, '#fff3d6', 0.8);
      for (const s of stars) {
        const a = s.a + t * (0.5 - 0.3 * (s.d / max)), r = s.d * k;
        g.globalAlpha = 0.45 + 0.5 * Math.sin(t * 2 + s.a * 9) ** 2; g.fillStyle = s.c;
        g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.6, s.s, s.s);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    };
  }],
  none: ['Nothing', 0, () => () => {}],
};

/** Plays an effect on the canvas and removes the canvas afterwards. */
export function playFinish(canvas, id, palette = null) {
  const [, seconds, make] = FINISH_FX[id] || FINISH_FX.confetti;
  if (!seconds) { canvas.remove(); return; }
  const dpr = Math.min(1.5, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d');
  const draw = make({ W, H, cols: palette?.length ? palette : COLOURS });
  let t0 = 0, last = 0;
  const frame = (now) => {
    if (!canvas.isConnected) return;
    t0 ||= now; last ||= now;
    const t = (now - t0) / 1000;
    if (t > seconds) { canvas.remove(); return; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    canvas.style.opacity = Math.min(1, t / 0.3, (seconds - t) / 1.2);
    draw(g, t, Math.min(0.05, (now - last) / 1000));
    last = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
export function previewFinish(id) {
  for (const old of document.querySelectorAll('.confetti')) old.remove();
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  document.body.append(canvas);
  playFinish(canvas, id);
}
