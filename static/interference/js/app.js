/* Electron Interference Explorer: the page.
 *
 * Wires the controls to the simulations in core.js, devices.js and
 * circuits.js and draws with draw.js. Work is scheduled frame by frame and
 * stops when there is nothing to compute: when paused, when a wave packet
 * has left the device, when a paused transistor has settled, or when the
 * plate is scrolled out of view.
 */
"use strict";
(function (EI) {
  EI.VERSION = "1.0.0";
  const { C, HB, clamp } = EI;
  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** "V_DS" → V<sub>DS</sub> for labels and notes written with underscores. */
  const subs = (s) => s.replace(/_([\w,]+)/g, "<sub>$1</sub>");
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  // range inputs show a red fill up to the thumb
  function paint(el) {
    const a = +el.min || 0;
    const b = el.max === "" ? 100 : +el.max;
    el.style.setProperty("--fill", (((+el.value - a) / (b - a || 1)) * 100).toFixed(2) + "%");
  }
  const paintAll = (root = document) => root.querySelectorAll('input[type="range"]').forEach(paint);
  document.addEventListener("input", (e) => e.target.type === "range" && paint(e.target));

  /** Segmented buttons: mark the current one and call fn with the chosen value. */
  function seg(id, cur, fn) {
    const el = $(id);
    el.querySelectorAll("button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.v === String(cur)));
      b.onclick = () => {
        el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        fn(b.dataset.v);
      };
    });
  }

  // ---------------------------------------------------------------- frame scheduling
  const ui = { mode: "device", frame: 0, last: 0 };
  let raf = 0;
  function wake() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    const dt = ui.last ? Math.min(0.1, (now - ui.last) / 1000) : 1 / 60;
    ui.last = now;
    const more = plateInView() && (ui.mode === "device" ? deviceFrame() : circuitFrame(dt));
    ui.frame++;
    if (more) wake();
    else ui.last = 0;
  }
  // only the plate of the current mode, and only while it is on screen, needs computing
  const inView = new Map();
  const plateInView = () => inView.get(ui.mode === "device" ? "view" : "cview") !== false;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) inView.set(e.target.id, e.isIntersecting);
    if (plateInView()) wake();
  });
  io.observe($("view"));
  io.observe($("cview"));

  // ================================================================ single device
  const cv = $("cv");
  const ctx = cv.getContext("2d");
  EI.colourBar($("cb"));
  const dv = {
    sim: null, dev: null, img: null, ov: null, cut: null,
    mass: 0.26, view: "dens", running: !reduceMotion, gain: 0, cutY: 0, rate: [0, 0, 0, 0], prev: [0, 0, 0, 0], idle: false,
  };
  const SPEED = [0, 1, 3, 6, 12, 24, 48]; // steps per frame
  const SPEED_NAMES = ["", "slowest", "slow", "medium", "fast", "faster", "fastest"];

  $("devs").innerHTML = EI.DEVICES.map((d) => `<button type="button" data-id="${d.id}">${d.name}</button>`).join("");
  $("devs").querySelectorAll("button").forEach((b) => (b.onclick = () => setDevice(b.dataset.id)));

  function buildOverlay() {
    const { sim, dev } = dv;
    const { Nx, Ny, dy } = sim.grid;
    const core = dev.atom
      ? (k, j) => {
          const f = dev.inLat(0, (j + 0.5) * dy, sim.p);
          return sim.lat[k] > 0.55 * f * 1.8 && f > 0.5;
        }
      : null;
    dv.ov = EI.materialOverlay(sim.mat, Nx, Ny, core);
  }

  function setDevice(id) {
    const dev = EI.DEVICES.find((d) => d.id === id) || EI.DEVICES[0];
    dv.dev = dev;
    $("devs").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === dev.id)));
    // the chosen Si mass carries over between devices; the HEMT brings its own
    if (dev.mass) dv.mass = dev.mass;
    else if (dv.mass === 0.067) dv.mass = 0.26;
    $("mass").value = String(dv.mass);
    const sim = (dv.sim = new EI.DeviceSim(dev));
    sim.mass = dv.mass;
    sim.buildKinetic();
    sim.buildPotential();
    buildOverlay();
    dv.cutY = dev.y0;
    dv.cut = sim.cut(dv.cutY);
    if (dev.res) {
      const r = EI.firstResonance(dv.cut.peaks);
      if (r) sim.E = +r.toFixed(4);
    }
    cv.width = dev.Nx;
    cv.height = dev.Ny;
    dv.img = ctx.createImageData(dev.Nx, dev.Ny);
    $("view").style.aspectRatio = `${dev.Lx}/${dev.Ly}`;
    $("view").style.setProperty("--ar", dev.Lx / dev.Ly);
    $("massBox").hidden = !!dev.atom;
    seg("srcSeg", sim.src, (v) => {
      sim.src = v;
      launch();
      updReads();
    });
    syncSource();
    buildParams();
    drawLabels();
    const title = dev.name.replace(/^Si /, "silicon ").toLowerCase().replace("hemt", "HEMT").replace("algaas/gaas", "AlGaAs/GaAs").replace("gaa", "GAA").replace("finfet", "FinFET").replace("mosfet", "MOSFET").replace("sio₂", "SiO₂").replace("si/", "Si/");
    $("nTitle").textContent = "Reading the " + title;
    $("nBody").innerHTML = dev.note.map((t) => `<p>${subs(t)}</p>`).join("");
    $("nRef").textContent = dev.ref;
    try {
      history.replaceState(null, "", "#" + dev.id);
    } catch (e) {}
    launch();
  }

  function launch() {
    dv.sim.launch();
    dv.gain = 0;
    dv.rate = [0, 0, 0, 0];
    dv.prev = [0, 0, 0, 0];
    setIdle(false);
    render();
    drawCut();
    drawT();
    bars();
    wake();
  }

  function setIdle(on) {
    dv.idle = on;
    $("idle").hidden = !on;
    if (on) $("idle").innerHTML = `The packet has left the device<br><button type="button" class="button small" id="idleRelaunch">Relaunch</button>`;
    const b = $("idleRelaunch");
    if (b) b.onclick = launch;
  }

  function syncSource() {
    const { sim, dev } = dv;
    const E = $("E");
    E.min = dev.atom ? 0.3 : 0.02;
    E.max = dev.Emax;
    E.step = dev.atom ? 0.01 : 0.005;
    E.value = sim.E;
    $("ang").value = sim.ang;
    const w = $("wid");
    w.min = dev.atom ? 0.5 : 2;
    w.max = dev.Ly;
    w.step = dev.atom ? 0.1 : 0.5;
    w.value = sim.w;
    updReads();
    paintAll($("devMode"));
  }

  function updReads() {
    const { sim, dev, view } = dv;
    const k = sim.k0();
    const m = sim.m;
    $("oE").textContent = sim.E.toFixed(3) + " eV";
    $("oAng").textContent = sim.ang + "°";
    $("oWid").textContent = (+sim.w).toFixed(1) + " nm";
    $("kRead").textContent = `λ = ${((2 * Math.PI) / k).toFixed(2)} nm · group velocity ${(((2 * C * k) / (m * HB)) * 10).toFixed(2)}×10⁵ m/s`;
    $("devRead").innerHTML = subs(dev.extra(sim.p, m, sim.E, sim.ang) || "");
    $("oGam").textContent = $("gam").value;
    $("oSpd").textContent = SPEED_NAMES[$("spd").value];
    const what = view === "avg" ? "Time-averaged probability density" : view === "phase" ? "Phase of ψ as hue, brightness from |ψ|²" : view === "re" ? "Real part of ψ: blue negative, orange positive" : "Probability density |ψ(x,y)|²";
    const who = dev.atom ? "a free electron (m₀) in the silicon lattice potential" : `an electron with m* = ${dv.mass} m₀`;
    $("cap").innerHTML = `<b>${dev.name}.</b> ${what} for ${who}, ${sim.src === "beam" ? "continuous monochromatic beam" : "Gaussian wave packet"} at ${sim.E.toFixed(2)} eV. Domain ${dev.Lx} × ${dev.Ly} nm, grid ${dev.Nx} × ${dev.Ny}.`;
  }

  function drawLabels() {
    const { dev, sim } = dv;
    $("labs").innerHTML = $("ovl").checked ? dev.labels(sim.p).map(([x, y, t]) => `<span class="lab" style="left:${(x / dev.Lx) * 100}%;top:${(y / dev.Ly) * 100}%">${t}</span>`).join("") : "";
    $("cut").style.top = (dv.cutY / dev.Ly) * 100 + "%";
    const sb = dev.atom ? 1 : 10;
    $("scale").querySelector("i").style.width = (sb / dev.Lx) * 100 * 2.5 + "%";
    $("scale").style.width = "40%";
    $("scale").querySelector("span").textContent = sb + " nm";
  }

  function fmtParam(v, u) {
    return (u === "nm" || u === "°" ? (+v).toFixed(1) : (+v).toFixed(2)) + " " + u;
  }
  function buildParams() {
    const { dev, sim } = dv;
    $("params").innerHTML = dev.params.map(([k, l, a, b, s]) => `<div class="ctl"><label for="p_${k}"><span>${subs(l)}</span> <output id="o_${k}"></output></label><input type="range" id="p_${k}" min="${a}" max="${b}" step="${s}" value="${sim.p[k]}"></div>`).join("");
    dev.params.forEach(([k, , , , , , u]) => {
      const el = $("p_" + k);
      const o = $("o_" + k);
      o.textContent = fmtParam(sim.p[k], u);
      el.oninput = () => {
        sim.p[k] = +el.value;
        o.textContent = fmtParam(sim.p[k], u);
        sim.buildPotential();
        buildOverlay();
        recut();
        drawLabels();
        updReads();
        if (!dv.running) render();
      };
    });
    paintAll($("params"));
  }

  function recut() {
    dv.cut = dv.sim.cut(dv.cutY);
    drawT();
    drawCut();
  }

  function render() {
    const { sim, img, view } = dv;
    const { re, im, avg } = sim;
    const N = re.length;
    let mx = 0;
    if (view === "avg") {
      for (let q = 0; q < N; q++) if (avg[q] > mx) mx = avg[q];
    } else {
      for (let q = 0; q < N; q++) {
        const p = re[q] * re[q] + im[q] * im[q];
        if (p > mx) mx = p;
      }
    }
    // display maximum follows the peak, rising at once and falling slowly
    dv.gain = dv.gain ? Math.max(mx, dv.gain * 0.92 + mx * 0.08) : mx;
    EI.paintField(img, re, im, avg, view, 1 / (dv.gain || 1), +$("gam").value, $("ovl").checked ? dv.ov : null);
    ctx.putImageData(img, 0, 0);
    $("clock").textContent = `t = ${sim.t.toFixed(sim.t < 100 ? 1 : 0)} fs`;
  }

  function drawCut() {
    const { sim, dev, cut, view } = dv;
    if (!cut) return;
    const { Nx } = sim.grid;
    const pr = new Float64Array(Nx);
    for (let i = 0; i < Nx; i++) {
      const q = cut.row * Nx + i;
      pr[i] = view === "avg" ? sim.avg[q] : sim.re[q] * sim.re[q] + sim.im[q] * sim.im[q];
    }
    EI.cutChart($("sCut"), { Vc: cut.Vc, Lx: dev.Lx, dx: sim.grid.dx, E: sim.E, Emax: dev.Emax, pr });
  }

  function drawT() {
    const { sim, dev, cut } = dv;
    if (!cut) return;
    EI.transmissionChart($("sT"), cut.curve, dev.Emax, sim.E);
    const pk = cut.peaks.slice(0, 4);
    $("resRead").innerHTML = pk.length
      ? "Transmission resonances: " + pk.map((p) => `<button type="button" class="button small" data-e="${p[0].toFixed(4)}">${p[0].toFixed(3)} eV</button>`).join("") +
        (pk[0][2] < 0.3 ? "<br>The lowest is very narrow: a long-lived state that a short packet mostly misses. Use the continuous beam to fill it." : "")
      : "No sharp resonances along this cut.";
    $("resRead").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      sim.E = +b.dataset.e;
      syncSource();
      drawT();
      launch();
    }));
  }

  function bars() {
    const { sim, dev } = dv;
    const L = sim.lost;
    let vals;
    let inside = 0;
    if (sim.src === "packet") {
      inside = sim.norm();
      vals = [...L, inside];
      $("barTitle").textContent = "Where the electron went";
      if (inside < 1e-3 && sim.t > 0 && !dv.idle) setIdle(true); // under 0.1% left: nothing more to see
    } else {
      // smoothed share of the outgoing flux through each edge
      for (let q = 0; q < 4; q++) dv.rate[q] = dv.rate[q] * 0.95 + (L[q] - dv.prev[q]) * 0.05;
      dv.prev = [...L];
      const rt = dv.rate.reduce((a, b) => a + b, 0) || 1;
      vals = dv.rate.map((v) => v / rt);
      $("barTitle").textContent = "Share of the steady flux leaving each edge";
    }
    const s = dev.sides;
    const rows = [[s[0], vals[0]], [s[1], vals[1]]];
    if (s[2] === s[3]) rows.push([s[2], vals[2] + vals[3]]);
    else rows.push([s[2], vals[2]], [s[3], vals[3]]);
    if (sim.src === "packet") rows.push(["Still in the device", inside]);
    $("bars").innerHTML = rows.map(([n, v]) => `<div><span>${n}</span><b><i style="width:${clamp(v * 100, 0, 100).toFixed(1)}%"></i></b><span>${(clamp(v, 0, 1) * 100).toFixed(0)}%</span></div>`).join("");
  }

  function deviceFrame() {
    if (!dv.running || dv.idle) return false;
    const { sim } = dv;
    const t0 = performance.now();
    const n = SPEED[$("spd").value];
    for (let i = 0; i < n && performance.now() - t0 < 30; i++) sim.step();
    // running average for the time-averaged view (faster while it is on screen)
    const a = dv.view === "avg" ? 0.03 : ui.frame % 4 === 0 ? 0.1 : 0;
    if (a) {
      const { re, im, avg } = sim;
      for (let q = 0; q < re.length; q++) avg[q] += a * (re[q] * re[q] + im[q] * im[q] - avg[q]);
    }
    render();
    if (ui.frame % 6 === 0) {
      drawCut();
      bars();
    }
    return !dv.idle;
  }

  function setRunning(on) {
    dv.running = on;
    $("play").textContent = on ? "Pause" : "Play";
    if (on) wake();
  }

  $("E").oninput = (e) => {
    dv.sim.E = +e.target.value;
    updReads();
    drawT();
    drawCut();
    if (dv.sim.src === "beam") launch();
  };
  $("E").onchange = () => dv.sim.src === "packet" && launch();
  $("ang").oninput = (e) => {
    dv.sim.ang = +e.target.value;
    updReads();
  };
  $("ang").onchange = launch;
  $("wid").oninput = (e) => {
    dv.sim.w = +e.target.value;
    updReads();
  };
  $("wid").onchange = launch;
  $("mass").onchange = (e) => {
    dv.mass = dv.sim.mass = +e.target.value;
    dv.sim.buildKinetic();
    recut();
    updReads();
    launch();
  };
  $("gam").oninput = () => {
    updReads();
    if (!dv.running || dv.idle) render();
  };
  $("spd").oninput = updReads;
  $("ovl").onchange = () => {
    drawLabels();
    render();
  };
  seg("viewSeg", dv.view, (v) => {
    dv.view = v;
    dv.gain = 0;
    updReads();
    render();
    drawCut();
  });
  $("play").onclick = () => setRunning(!dv.running);
  $("relaunch").onclick = launch;

  // the cut line: click or drag on the plate, or arrow keys
  const vw = $("view");
  function moveCut(y) {
    dv.cutY = clamp(y, 0, dv.dev.Ly - 0.01);
    drawLabels();
    recut();
  }
  const cutFrom = (e) => {
    const r = vw.getBoundingClientRect();
    moveCut(((e.clientY - r.top) / r.height) * dv.dev.Ly);
  };
  vw.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    vw.setPointerCapture(e.pointerId);
    cutFrom(e);
  });
  vw.addEventListener("pointermove", (e) => e.buttons && cutFrom(e));
  new ResizeObserver(() => {
    if (ui.mode === "device" && dv.sim) {
      drawCut();
      drawT();
    }
  }).observe($("sCut"));

  // ================================================================ in a circuit
  const ccv = $("ccv");
  const cctx = ccv.getContext("2d");
  const ch = new EI.ChannelView();
  ccv.width = EI.CX.Nx;
  ccv.height = EI.CX.Ny;
  const cs = {
    id: "inverter", cir: EI.CIRCUITS.inverter, p: {}, d: null, sel: "n", play: !reduceMotion, ct: 0, ready: false,
    img: cctx.createImageData(EI.CX.Nx, EI.CX.Ny), ov: null, gain: 0, swap: null, branches: [], wave: null, iv: null, busy: false,
  };
  const CRATE = [0, 2, 5, 10, 20, 50, 100]; // ps of circuit time per second
  const SETTLED_FS = 2000; // a paused transistor stops computing this long after its last bias change

  $("cirs").innerHTML = Object.entries(EI.CIRCUITS).map(([k, c]) => `<button type="button" data-id="${k}">${c.name}</button>`).join("");
  $("cirs").querySelectorAll("button").forEach((b) => (b.onclick = () => setCircuit(b.dataset.id)));
  const selDev = () => cs.d.devs.find((d) => d.id === cs.sel) || cs.d.devs[0];

  function selectTransistor(dvc) {
    ch.setDevice(dvc);
    cs.ov = EI.materialOverlay(ch.mat, EI.CX.Nx, EI.CX.Ny);
    cs.gain = 0;
    cs.swap = null;
    $("cvTitle").textContent = `Inside ${dvc.lab}: ${dvc.t === "p" ? "holes in the valence band" : "conduction-band electrons"}`;
  }

  function setCircuit(id) {
    cs.id = EI.CIRCUITS[id] ? id : "inverter";
    cs.cir = EI.CIRCUITS[cs.id];
    cs.p = EI.defaults(cs.cir);
    cs.sel = cs.cir.sel;
    $("cirs").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === cs.id)));
    buildCParams();
    cs.d = EI.simulate(cs.cir, cs.p);
    cs.ct = cs.d.P * (cs.id === "inverter" ? 0.2 : cs.id === "sram" ? 0.15 : 0.25);
    selectTransistor(selDev());
    refresh();
    const c = cs.cir;
    $("cnTitle").textContent = "Reading the " + c.name.replace(/^(\w)/, (x) => x.toLowerCase()).replace("cMOS", "CMOS");
    $("cnBody").innerHTML = c.note.map((t) => `<p>${subs(t)}</p>`).join("");
    $("cnRef").textContent = c.ref;
    try {
      history.replaceState(null, "", "#" + cs.id);
    } catch (e) {}
    wake();
  }

  /** Re-simulate after a parameter change and redraw everything that depends on it. */
  function refresh() {
    const { cir, p } = cs;
    cs.d = EI.simulate(cir, p);
    if (!cs.d.devs.some((x) => x.id === cs.sel)) {
      cs.sel = cir.sel;
      selectTransistor(selDev());
    }
    ch.dev = selDev();
    cs.ct = Math.min(cs.ct, cs.d.P);
    drawSchematic();
    drawWaves();
    drawIV();
    const m = cir.measure(cs.d, p);
    $("cread").innerHTML = cir.describe(m, p) + (cs.id === "cs-amp" ? ` <button type="button" class="button small" id="cbias">Centre the bias (V<sub>out</sub> = V<sub>DD</sub>/2)</button>` : "");
    const cb = $("cbias");
    if (cb)
      cb.onclick = () => {
        EI.centerBias(cir, p);
        buildCParams();
        refresh();
      };
    $("fW").style.minHeight = 100 * cir.strips(p).length + 30 + "px";
    const s = EI.sample(cs.d, cs.ct);
    const b = EI.biasOf(s, selDev(), p.VDD);
    ch.setBias(b.VG, b.VD, true);
    channelLabels(b.sw);
    readouts(s, b);
    wake();
  }

  function buildCParams() {
    const { cir, p } = cs;
    $("cparams").innerHTML = cir.params.map(([k, l, a, b, s]) => `<div class="ctl"><label for="c_${k}"><span>${subs(l)}</span> <output id="oc_${k}"></output></label><input type="range" id="c_${k}" min="${a}" max="${b}" step="${s}" value="${p[k]}"></div>`).join("");
    let pending = false;
    cir.params.forEach(([k, , , , , , u]) => {
      const el = $("c_" + k);
      const o = $("oc_" + k);
      const show = () => (o.textContent = (u === "V" ? (+p[k]).toFixed(k === "va" ? 3 : 2) : (+p[k]).toFixed(u === "fF" ? 1 : 0)) + " " + u);
      show();
      el.oninput = () => {
        p[k] = +el.value;
        show();
        if (!pending) {
          pending = true;
          requestAnimationFrame(() => {
            pending = false;
            refresh();
          });
        }
      };
    });
    paintAll($("cparams"));
  }

  function channelLabels(sw) {
    const dvc = ch.dev;
    const p = dvc.t === "p";
    const a = sw ? dvc.d : dvc.s;
    const b = sw ? dvc.s : dvc.d;
    const pp = p ? "p<sup>+</sup>" : "n<sup>+</sup>";
    const nm = (k) => ({ 0: "ground", VDD: "V<sub>DD</sub>", out: "V<sub>out</sub>", in: "V<sub>in</sub>", Q: "Q", QB: "Q̄", BL: "BL", BLB: "BL̄", WL: "WL" })[k] || (k[0] === "v" ? `V<sub>${+k.slice(1) + 1}</sub>` : k);
    cs.swap = sw;
    const L = [[11, 3, "spacer"], [32, 2.5, `gate (${nm(dvc.g)})`], [11, 12, `${pp} source (${nm(a)})`], [53, 12, `${pp} drain (${nm(b)})`], [32, 26, p ? "n-well" : "p-body"]];
    $("clabs").innerHTML = L.map(([x, y, t]) => `<span class="lab" style="left:${(x / EI.CX.Lx) * 100}%;top:${(y / EI.CX.Ly) * 100}%">${t}</span>`).join("");
  }

  function drawSchematic() {
    const s = EI.SCHEMATICS[cs.id](cs.p);
    const el = $("sch");
    const vb = s.vb.split(" ").map(Number);
    el.setAttribute("viewBox", s.vb);
    $("schf").style.aspectRatio = vb[2] + "/" + vb[3];
    $("schf").style.minHeight = "0";
    el.innerHTML = s.svg + s.br.map((b, i) => `<path id="br${i}" d="${b[0]}" fill="none" stroke="none"/>`).join("") + `<g id="dots"></g>`;
    cs.branches = s.br.map((b, i) => ({ ...EI.samplePath($("br" + i)), key: b[1], off: 0 }));
    $("schNote").textContent = cs.cir.hint;
    el.querySelectorAll(".fet").forEach((g) => {
      g.classList.toggle("sel", g.dataset.d === cs.sel);
      const go = () => {
        if (cs.sel === g.dataset.d) return;
        cs.sel = g.dataset.d;
        el.querySelectorAll(".fet").forEach((h) => h.classList.toggle("sel", h === g));
        selectTransistor(selDev());
        const b = EI.biasOf(EI.sample(cs.d, cs.ct), selDev(), cs.p.VDD);
        ch.setBias(b.VG, b.VD, true);
        channelLabels(b.sw);
        drawIV();
        wake();
      };
      g.onclick = go;
      g.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      };
    });
  }

  /** Electrons as dots moving against conventional current, at a speed proportional to it. */
  function drawDots(s, dt) {
    let h = "";
    for (const b of cs.branches) {
      const I = s[b.key] || 0;
      b.off = (b.off - (I / cs.d.Imax) * 45 * dt + 1e6 * 16) % 16;
      if (Math.abs(I) < cs.d.Imax * 0.01) continue;
      for (let d = b.off; d < b.L; d += 16) {
        const [x, y] = EI.pointAt(b, d);
        h += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`;
      }
    }
    $("dots").innerHTML = h;
  }

  function drawWaves() {
    cs.wave = EI.waveChart($("sW"), cs.d, cs.cir.strips(cs.p));
    cursor();
  }
  function drawIV() {
    const { d, p, cir } = cs;
    const dvc = selDev();
    const traj = [];
    for (let i = 0; i <= EI.NSAMP; i += 3) {
      const b = EI.biasOf(EI.sampleAt(d, i), dvc, p.VDD);
      traj.push([b.VD, b.I * 1e6]);
    }
    const isP = dvc.t === "p";
    cs.iv = EI.ivChart($("sIV"), { isP, tab: isP ? EI.model.tabP : EI.model.tabN, Wd: p[dvc.W], VDD: p.VDD, traj, RD: cir.load ? p.RD : 0 });
    $("ivTitle").textContent = `Output characteristics of ${dvc.lab}, with its path through the cycle`;
    cursor();
  }
  function cursor() {
    const c = $("wcur");
    if (c && cs.wave) {
      const x = cs.wave.xs(cs.ct).toFixed(1);
      c.setAttribute("x1", x);
      c.setAttribute("x2", x);
    }
    const pt = $("ivpt");
    if (pt && cs.iv) {
      const b = EI.biasOf(EI.sample(cs.d, cs.ct), selDev(), cs.p.VDD);
      pt.setAttribute("cx", cs.iv.xs(b.VD).toFixed(1));
      pt.setAttribute("cy", cs.iv.ys(b.I * 1e6).toFixed(1));
    }
  }

  function readouts(s, b) {
    const fv = (v) => v.toFixed(3) + " V";
    const fi = (v) => (v * 1e6).toFixed(1) + " µA";
    for (const [id, k, u] of cs.cir.texts) {
      const e = $(id);
      if (e) e.textContent = u === "V" ? fv(s[k]) : fi(s[k]);
    }
    if (b.sw !== cs.swap) channelLabels(b.sw);
    const ct = cs.ct;
    $("oct").textContent = ct.toFixed(1) + " ps";
    const settled = ch.t - ch.settle;
    $("cclock").textContent = cs.play && settled < 1 ? `circuit t = ${ct.toFixed(1)} ps · electrons tracking` : settled < 400 ? `circuit t = ${ct.toFixed(1)} ps · settling, ${settled.toFixed(0)} fs` : `circuit t = ${ct.toFixed(1)} ps · settled`;
    const dvc = selDev();
    const isP = dvc.t === "p";
    const kT = EI.model.kT;
    const on = b.I > cs.d.Imax * 0.02;
    const region = !on ? (b.VG < 0.5 ? "off (subthreshold)" : "on, no drain bias") : b.VD < 4 * kT + 0.03 ? "linear" : "saturation";
    $("nowTitle").textContent = cap(dvc.lab) + " now";
    $("cnow").innerHTML = [
      [isP ? "V<sub>SG</sub>" : "V<sub>GS</sub>", fv(b.VG)],
      [isP ? "V<sub>SD</sub>" : "V<sub>DS</sub>", fv(b.VD)],
      ["I<sub>D</sub>", fi(b.I)],
      ["Source barrier above band edge", (EI.phiB(b.VG, b.VD) * 1000).toFixed(0) + " meV"],
      ["Fermi level", (EI.efOf(ch.m) * 1000).toFixed(0) + " meV"],
      ["Region", region],
    ].map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join("");
    $("ccap").innerHTML = `<b>${cap(dvc.lab)} at t = ${ct.toFixed(1)} ps.</b> ${isP ? "Hole" : "Electron"} density summed over ${ch.K} energ${ch.K > 1 ? "ies" : "y"} injected from each contact at ${Math.round(kT / EI.KB)} K${isP ? " (valence band drawn inverted, so holes sit at the bottom of their band like electrons)" : ""}. Arrows show the net ${isP ? "hole" : "electron"} probability current. The source is whichever terminal sits lower in energy for the carrier, so it can swap during the cycle. Domain ${EI.CX.Lx} × ${EI.CX.Ly} nm, 20 nm gate.`;
  }

  function renderChannel() {
    const rho = ch.density();
    let mx = 0;
    for (let q = 0; q < rho.length; q++) if (rho[q] > mx) mx = rho[q];
    cs.gain = cs.gain ? cs.gain * 0.97 + mx * 0.03 : mx;
    EI.paintDensity(cs.img, rho, 1 / (cs.gain || 1), +$("cgam").value, cs.ov);
    cctx.putImageData(cs.img, 0, 0);
  }
  function arrows() {
    if ($("carrows").checked) EI.drawArrows($("carr"), ch, cs.gain, Math.sqrt((EI.efOf(ch.m) * ch.m) / C));
    else $("carr").getContext("2d").clearRect(0, 0, $("carr").width, $("carr").height);
  }

  function circuitFrame(dt) {
    if (!cs.ready || !cs.d) return false;
    if (cs.play) {
      cs.ct = (cs.ct + CRATE[$("crate").value] * dt) % cs.d.P;
      $("ct").value = cs.ct / cs.d.P;
      paint($("ct"));
    }
    const s = EI.sample(cs.d, cs.ct);
    const b = EI.biasOf(s, selDev(), cs.p.VDD);
    ch.setBias(b.VG, b.VD);
    const busy = cs.play || ch.t - ch.settle < SETTLED_FS;
    if (busy) {
      const t0 = performance.now();
      for (let n = 0; n < 40 && performance.now() - t0 < 20; n++) ch.step();
      renderChannel();
      if (ui.frame % 2 === 0) arrows();
    }
    if (!reduceMotion || cs.play) drawDots(s, dt);
    if (busy && ui.frame % 3 === 0) {
      readouts(s, b);
      cursor();
    } else if (!busy && cs.busy) readouts(s, b); // one last update showing "settled"
    cs.busy = busy;
    return busy || !reduceMotion;
  }

  function setPlay(on) {
    cs.play = on;
    $("cplay").textContent = on ? "Pause" : "Play";
    wake();
  }
  function pauseAt(t) {
    cs.ct = t;
    if (cs.play) setPlay(false);
    cursor();
    wake();
  }
  $("cplay").onclick = () => setPlay(!cs.play);
  $("ct").oninput = (e) => pauseAt(+e.target.value * cs.d.P);
  const sW = $("sW");
  const scrub = (e) => {
    const r = sW.getBoundingClientRect();
    if (!cs.wave) return;
    const m = cs.wave.m;
    pauseAt(clamp((e.clientX - r.left - m.l) / (r.width - m.l - m.r), 0, 0.9999) * cs.d.P);
    $("ct").value = cs.ct / cs.d.P;
    paint($("ct"));
  };
  sW.addEventListener("pointerdown", (e) => {
    sW.setPointerCapture(e.pointerId);
    sW._drag = true;
    scrub(e);
  });
  sW.addEventListener("pointermove", (e) => sW._drag && scrub(e));
  sW.addEventListener("pointerup", () => (sW._drag = false));
  const showRate = () => ($("ocrate").textContent = CRATE[$("crate").value] + " ps per second");
  $("crate").oninput = showRate;
  showRate();
  const showGam = () => ($("ocgam").textContent = $("cgam").value);
  $("cgam").oninput = () => {
    showGam();
    renderChannel();
  };
  showGam();
  $("carrows").onchange = () => {
    arrows();
    wake();
  };
  $("temp").oninput = () => {
    $("otemp").textContent = $("temp").value + " K";
    EI.setTemperature(+$("temp").value);
    if (ch.dev) ch.setBias(ch.vg, ch.vd, true);
    wake();
  };
  $("otemp").textContent = "300 K";
  $("temp").onchange = () => computeTables("Recomputing transistor currents at the new temperature");
  seg("kSeg", "3", (v) => {
    ch.setEnergies(+v);
    wake();
  });
  new ResizeObserver(() => {
    if (ui.mode === "circuit" && cs.d) {
      drawWaves();
      drawIV();
    }
  }).observe(sW);

  /** Build the current tables a slice at a time, showing progress, then (re)draw the circuit. */
  function computeTables(msg) {
    $("ccap").textContent = msg + "…";
    return EI.buildTablesAsync((f) => ($("ccap").textContent = `${msg}… ${Math.round(f * 100)}%`)).then((done) => {
      if (!done) return;
      if (!cs.ready) {
        cs.ready = true;
        setCircuit(cs.pendingId || cs.id);
      } else refresh();
    });
  }

  // ================================================================ modes, routing, keys
  const LEDE = {
    device: "A coherent electron solved from the time-dependent Schrödinger equation on textbook device geometries. Bright bands are constructive interference, dark gaps destructive.",
    circuit: "The circuit sets each transistor's terminal voltages; inside, the Schrödinger solver shows the electrons settling into that bias. Scrub through the cycle to watch the device switch.",
  };
  function setMode(mode, id) {
    ui.mode = mode;
    $("devMode").hidden = mode !== "device";
    $("cirMode").hidden = mode !== "circuit";
    $("devBtns").hidden = mode !== "device";
    $("modeSeg").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === mode)));
    $("lede").textContent = LEDE[mode];
    ui.visible = true;
    if (mode === "device") setDevice(EI.DEVICES.some((d) => d.id === id) ? id : dv.dev ? dv.dev.id : EI.DEVICES[0].id);
    else if (!cs.ready) {
      cs.pendingId = EI.CIRCUITS[id] ? id : cs.id;
      computeTables("Computing ballistic transistor currents");
    } else setCircuit(EI.CIRCUITS[id] ? id : cs.id);
    wake();
  }
  $("modeSeg").querySelectorAll("button").forEach((b) => (b.onclick = () => setMode(b.dataset.v)));

  function step(dir) {
    if (ui.mode === "device") {
      const i = EI.DEVICES.indexOf(dv.dev);
      setDevice(EI.DEVICES[(i + dir + EI.DEVICES.length) % EI.DEVICES.length].id);
    } else if (cs.ready) {
      const ks = Object.keys(EI.CIRCUITS);
      setCircuit(ks[(ks.indexOf(cs.id) + dir + ks.length) % ks.length]);
    }
  }
  const keys = $("keys");
  $("keysBtn").onclick = () => keys.showModal();
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || keys.open) return;
    const tag = document.activeElement.tagName;
    if (/INPUT|SELECT|TEXTAREA/.test(tag)) return; // keys belong to the control in focus
    if (e.key === "?") {
      e.preventDefault();
      keys.showModal();
    } else if (e.code === "Space" && tag !== "BUTTON" && !document.activeElement.closest(".fet")) {
      e.preventDefault();
      if (ui.mode === "circuit") setPlay(!cs.play);
      else setRunning(!dv.running);
    } else if (e.key === "r" && ui.mode === "device") launch();
    else if (e.key === "[" || e.key === "]") step(e.key === "]" ? 1 : -1);
    else if (e.key === "m") setMode(ui.mode === "device" ? "circuit" : "device");
    else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && ui.mode === "device") {
      e.preventDefault();
      moveCut(dv.cutY + (e.key === "ArrowUp" ? -1 : 1) * (dv.dev.Ly / 64));
    }
  });

  function route() {
    const k = location.hash.slice(1);
    if (EI.CIRCUITS[k]) {
      if (ui.mode !== "circuit" || k !== cs.id) setMode("circuit", k);
    } else if (EI.DEVICES.some((d) => d.id === k)) {
      if (ui.mode !== "device" || k !== dv.dev.id) setMode("device", k);
    }
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", () => !document.hidden && wake());

  EI.app = { dv, cs, ch, ui }; // for inspection from the console
  $("version").textContent = "v" + EI.VERSION;
  setRunning(dv.running);
  $("cplay").textContent = cs.play ? "Pause" : "Play";
  const h = location.hash.slice(1);
  if (EI.CIRCUITS[h]) setMode("circuit", h);
  else setMode("device", h);
  paintAll();

  // offline use and "Install app" when served over http(s); a local file needs neither
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})(globalThis.EI);
