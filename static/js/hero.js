// hero.js -- the header figure.
// An electron beam entering a gate-all-around nanosheet stack, solved live by
// the Electron Interference Explorer's own time-dependent Schrödinger code
// (/interference/js/core.js and devices.js, loaded before this file). Each dot
// is |ψ|² at that point: the fringes are the incoming wave interfering with
// its reflection, and the three bright rows are the channels. Faint dots trace
// the device's edges. The beam settles into a steady state after about 150 fs,
// so the solver runs until then and stops; nothing computes after that.
(() => {
  "use strict";
  const canvas = document.getElementById("field");
  const readout = document.getElementById("field-readout");
  const EI = window.EI;
  if (!canvas || !canvas.getContext || !EI || !EI.DeviceSim) return;

  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dev = EI.DEVICES.find((d) => d.id === "nanosheet");
  const sim = new EI.DeviceSim(dev);
  sim.buildKinetic();
  sim.buildPotential();
  sim.src = "beam";
  sim.launch();

  const { Nx, Ny } = sim.grid;
  const T_END = 150;         // fs: the beam has filled the device and settled
  const STEPS = 4;           // solver steps per frame, about 0.3 fs
  const PITCH = 11;          // dot spacing, CSS px
  const LEVELS = 8;          // dots are drawn in this many brightness buckets
  const rho = new Float32Array(Nx * Ny);
  const edge = new Uint8Array(Nx * Ny);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) {
    const q = j * Nx + i, m = sim.mat[q];
    edge[q] = (i > 0 && sim.mat[q - 1] !== m) || (j > 0 && sim.mat[q - Nx] !== m) ? 1 : 0;
  }

  let W = 0, H = 0, dpr = 1, colors, peak = 0, running = false, done = false, visible = true;

  function palette() {
    const s = getComputedStyle(document.documentElement);
    colors = { ink: s.getPropertyValue("--ink").trim(), red: s.getPropertyValue("--accent").trim() };
  }

  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // Where the figure goes: beside the text where there is room for it, else
  // in a band above the text, so it never runs behind the words. The device
  // is mirrored and anchored right, so the source and its fringes show in
  // full and the far end of the channels is what gets cropped.
  function region() {
    const text = canvas.parentNode.querySelector(".hero-text");
    const box = canvas.getBoundingClientRect();
    if (text && W >= 900) {
      // the right edge of the words themselves, not of their (wider) boxes
      const range = document.createRange();
      range.selectNodeContents(text);
      let right = 0;
      for (const r of range.getClientRects()) if (r.width) right = Math.max(right, r.right - box.left);
      const x = Math.max(W * 0.46, right + 32);
      if (W - x >= 380) return { x, y: 0, w: W - x, h: H };
    }
    const top = text ? text.getBoundingClientRect().top - box.top : H * 0.42;
    return { x: 0, y: 0, w: W, h: Math.max(120, top - 18) };
  }

  function draw() {
    if (!W || !colors) return;
    let mx = 0;
    for (let q = 0; q < rho.length; q++) {
      const v = sim.re[q] * sim.re[q] + sim.im[q] * sim.im[q];
      rho[q] = v; if (v > mx) mx = v;
    }
    peak = Math.max(mx, peak * 0.97);   // eases the scale so early frames don't flicker
    const R = region();
    const s = Math.max(R.w / dev.Lx, R.h / dev.Ly), ox = R.x + R.w - dev.Lx * s, oy = R.y + (R.h - dev.Ly * s) / 2;
    const ink = Array.from({ length: LEVELS + 2 }, () => new Path2D()), red = Array.from({ length: LEVELS }, () => new Path2D());
    for (let y = R.y + PITCH / 2; y < R.y + R.h; y += PITCH) {
      const j = Math.floor(((y - oy) / (dev.Ly * s)) * Ny);
      if (j < 0 || j >= Ny) continue;
      for (let x = R.x + PITCH / 2; x < R.x + R.w; x += PITCH) {
        const u = (x - ox) / (dev.Lx * s);
        if (u < 0 || u >= 1) continue;
        const q = j * Nx + (Nx - 1 - Math.floor(u * Nx));
        const v = peak ? Math.sqrt(rho[q] / peak) : 0;
        if (v > 0.05) {
          const k = Math.min(LEVELS - 1, Math.floor(v * LEVELS)), r = 0.7 + 3.3 * v;
          const path = v > 0.72 ? red[k] : ink[k];
          path.moveTo(x + r, y); path.arc(x, y, r, 0, 2 * Math.PI);
        } else {
          const path = ink[edge[q] ? LEVELS + 1 : LEVELS], r = edge[q] ? 1.3 : 0.7;
          path.moveTo(x + r, y); path.arc(x, y, r, 0, 2 * Math.PI);
        }
      }
    }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = colors.ink;
    for (let k = 0; k < LEVELS; k++) { ctx.globalAlpha = 0.25 + (0.75 * (k + 0.5)) / LEVELS; ctx.fill(ink[k]); }
    ctx.globalAlpha = 0.13; ctx.fill(ink[LEVELS]);
    ctx.globalAlpha = 0.45; ctx.fill(ink[LEVELS + 1]);
    ctx.fillStyle = colors.red;
    for (let k = 0; k < LEVELS; k++) { ctx.globalAlpha = 0.25 + (0.75 * (k + 0.5)) / LEVELS; ctx.fill(red[k]); }
    ctx.globalAlpha = 1;
    // a soft edge where the figure meets the text
    const fade = W >= 900 ? ctx.createLinearGradient(R.x, 0, R.x + 140, 0) : ctx.createLinearGradient(0, R.y + R.h, 0, R.y + R.h - 90);
    fade.addColorStop(0, "#000"); fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = fade;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    ctx.globalCompositeOperation = "source-over";
    if (readout) readout.textContent = done ? "steady state" : `t = ${sim.t.toFixed(0)} fs`;
  }

  function finish() { done = true; running = false; draw(); }

  function frame() {
    if (!running) return;
    for (let k = 0; k < STEPS; k++) sim.step();
    draw();
    if (sim.t >= T_END) return finish();
    requestAnimationFrame(frame);
  }

  function start() {
    if (done || running || !visible) return;
    running = true; requestAnimationFrame(frame);
  }

  // With reduced motion: no animation, only the settled picture, computed in short slices.
  function settleQuietly() {
    const t0 = performance.now();
    while (sim.t < T_END && performance.now() - t0 < 12) sim.step();
    if (sim.t < T_END) setTimeout(settleQuietly, 0); else finish();
  }

  palette();
  size();
  canvas.classList.add("live");
  addEventListener("resize", () => { clearTimeout(size.t); size.t = setTimeout(size, 150); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { palette(); draw(); });
  if (still.matches) settleQuietly();
  else {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else running = false; }).observe(canvas);
    start();
  }
})();
