// raster.js -- the header figure.
// A laser steps across an imaginary 900 x 300 um die in raster order, the
// way a TPA bench maps single-event sensitivity. Points that respond turn
// red and decay, leaving a faint offset: the map builds up as it scans.
// Illustrative only; no measured data is drawn here.
(() => {
  "use strict";
  const canvas = document.getElementById("raster");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const readout = document.getElementById("raster-readout");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const DIE_W = 900, DIE_H = 300;              // um
  const PX = 14, PY = 17;                      // grid pitch on screen, px
  let W, H, cols, rows, sens, resp, beam, colors, seed = 4257, last = 0, running = true;

  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function palette() {
    const s = getComputedStyle(document.documentElement);
    colors = { ink: s.getPropertyValue("--ink").trim(), red: s.getPropertyValue("--accent").trim() };
  }

  // a made-up floorplan: a few blocks of different sensitivity, one hot pass device
  function layout() {
    const blocks = [];
    for (let i = 0; i < 7; i++) {
      blocks.push({ x: rand() * 0.9, y: rand() * 0.8, w: 0.04 + rand() * 0.16, h: 0.08 + rand() * 0.3, s: 0.25 + rand() * 0.5 });
    }
    blocks.push({ x: 0.55 + rand() * 0.2, y: 0.1 + rand() * 0.2, w: 0.12, h: 0.42, s: 1 });
    sens = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u = c / cols, v = r / rows;
      let s = 0;
      for (const b of blocks) {
        const dx = Math.max(b.x - u, 0, u - b.x - b.w), dy = Math.max(b.y - v, 0, v - b.y - b.h);
        s = Math.max(s, b.s * Math.exp(-(dx * dx + dy * dy) * 900));
      }
      sens[r * cols + c] = s > 0.18 ? s * (0.75 + rand() * 0.25) : 0;
    }
    resp = new Float32Array(cols * rows);
    beam = 0;
  }

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(W / PX) + 1; rows = Math.ceil(H / PY) + 1;
    palette(); layout();
    if (still.matches) { for (let i = 0; i < cols * rows * 0.72; i++) hit(i); draw(); }
  }

  // fade the field out where the headline sits (lower left; on a phone, the
  // text spans the width, so keep the field to the top band)
  function mask(x, y) {
    if (W < 760) { const m = Math.max(0, Math.min(1, (0.4 - y / H) / 0.12)); return m * m; }
    const dx = x / W - 0.18, dy = y / H - 0.82;
    const m = Math.min(1, Math.sqrt(dx * dx * 1.2 + dy * dy * 2.6) * 1.55);
    return m * m;
  }

  function hit(i) {
    if (sens[i]) resp[i] = Math.max(resp[i], sens[i]);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    const bi = beam % (cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = c * PX + (r % 2) * (PX / 2), y = r * PY;
      const m = mask(x, y);
      if (m < 0.02) continue;
      const v = resp[i], scanned = i < bi;
      const len = 5 + v * 9;
      ctx.globalAlpha = m * (v > 0.04 ? 0.35 + 0.65 * v : scanned ? 0.3 : 0.16);
      ctx.strokeStyle = v > 0.04 ? colors.red : colors.ink;
      ctx.lineWidth = v > 0.04 ? 1.6 : 1.2;
      ctx.beginPath(); ctx.moveTo(x, y - len / 2); ctx.lineTo(x, y + len / 2); ctx.stroke();
    }
    if (!still.matches) {               // the beam: a small crosshair
      const r = Math.floor(bi / cols), c = bi % cols;
      const x = c * PX + (r % 2) * (PX / 2), y = r * PY;
      ctx.globalAlpha = 1; ctx.strokeStyle = colors.red; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y);
      ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9);
      ctx.stroke();
      if (readout) {
        const um = (n, d, span) => String(Math.round((n / d) * span)).padStart(3, "0");
        readout.textContent = `fig. 0  ·  x ${um(c, cols, DIE_W)} µm  y ${um(r, rows, DIE_H)} µm  ·  4 µm pitch  ·  ${Math.round((bi / (cols * rows)) * 100)}%`;
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    if (!running) return;
    const dt = Math.min(64, t - (last || t)); last = t;
    const steps = Math.max(1, Math.round(dt * 0.11));        // ~110 points a second
    for (let k = 0; k < steps; k++) { hit(beam % (cols * rows)); beam++; }
    const decay = Math.exp(-dt / 2600);                        // recoverable part fades...
    for (let i = 0; i < resp.length; i++) if (resp[i]) resp[i] = Math.max(sens[i] * 0.32, resp[i] * decay); // ...an offset stays
    if (beam >= cols * rows * 1.05) { seed += 1; layout(); }
    draw();
    requestAnimationFrame(frame);
  }

  size();
  canvas.classList.add("live");
  addEventListener("resize", () => { clearTimeout(size.t); size.t = setTimeout(size, 150); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { palette(); draw(); });
  new IntersectionObserver(([e]) => {
    const on = e.isIntersecting && !still.matches;
    if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    running = on;
  }).observe(canvas);
  if (!still.matches) requestAnimationFrame(frame);
  else if (readout) readout.textContent = "fig. 0  laser raster over a die (illustrative)";
})();
