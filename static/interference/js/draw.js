/* Electron Interference Explorer: drawing.
 *
 * Colour maps and the heat-map renderer for the black plate, the SVG charts
 * (band-edge cut, T(E), waveforms, output characteristics) and the circuit
 * schematics. Chart colours come from the page's CSS variables, so they
 * follow light and dark mode.
 */
"use strict";
(function (EI) {
  const { clamp } = EI;

  // ---------------------------------------------------------------- colour
  // material overlay colours [r, g, b, alpha]: Si, oxide, gate, metal, n+ Si, p Si, AlGaAs
  const MAT = [[0, 0, 0, 0], [110, 170, 255, 0.3], [150, 155, 165, 0.55], [220, 180, 90, 0.35], [255, 80, 160, 0.07], [80, 200, 255, 0.07], [90, 220, 140, 0.16]];

  // inferno (matplotlib), as a degree-6 polynomial fit per channel
  const INFERNO = [[0.0002189, 0.001651, -0.0194809], [0.1065134, 0.5639564, 3.9327124], [11.6024931, -3.972854, -15.9423941], [-41.7039961, 17.4363989, 44.3541452],
    [77.1629357, -33.4023589, -81.8073093], [-71.3194282, 32.6260643, 73.2095199], [25.1311262, -12.242669, -23.0703250]];
  const LUT = new Uint8Array(768); // |ψ|²: inferno
  const DIV = new Uint8Array(768); // Re ψ: blue (−) through black to orange (+)
  const HUE = new Uint8Array(768); // phase: hue wheel
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    for (let c = 0; c < 3; c++) {
      let v = 0;
      for (let p = 6; p >= 0; p--) v = v * t + INFERNO[p][c];
      LUT[i * 3 + c] = clamp(Math.round(v * 255), 0, 255);
    }
    const u = t * 2 - 1;
    const A = u < 0 ? [70, 150, 255] : [255, 170, 60];
    const f = Math.abs(u) ** 0.8;
    for (let c = 0; c < 3; c++) DIV[i * 3 + c] = Math.round(8 + (A[c] - 8) * f);
    const h = t * 6;
    const x = 1 - Math.abs((h % 2) - 1);
    const rgb = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
    for (let c = 0; c < 3; c++) HUE[i * 3 + c] = Math.round(rgb[c] * 255);
  }

  function colourBar(canvas) {
    const c = canvas.getContext("2d");
    const d = c.createImageData(256, 1);
    for (let i = 0; i < 256; i++) {
      d.data[i * 4] = LUT[i * 3];
      d.data[i * 4 + 1] = LUT[i * 3 + 1];
      d.data[i * 4 + 2] = LUT[i * 3 + 2];
      d.data[i * 4 + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }

  /** Material tint with white outlines (faint between semiconductor regions);
   *  atomCore(k, j), if given, marks lattice sites. Returns RGBA floats. */
  function materialOverlay(mat, Nx, Ny, atomCore) {
    const ov = new Float32Array(Nx * Ny * 4);
    const semi = (m) => m === 0 || m > 3;
    for (let j = 0; j < Ny; j++) {
      for (let i = 0; i < Nx; i++) {
        const k = j * Nx + i;
        const m = mat[k];
        const o = k * 4;
        const c = MAT[m];
        let r = c[0];
        let g = c[1];
        let b = c[2];
        let a = c[3];
        const edge = (i < Nx - 1 && mat[k + 1] !== m) || (j < Ny - 1 && mat[k + Nx] !== m);
        if (edge) {
          const soft = semi(m) && (i === Nx - 1 || semi(mat[k + 1])) && (j === Ny - 1 || semi(mat[k + Nx]));
          r = g = b = 255;
          a = soft ? 0.22 : 0.6;
        }
        if (atomCore && atomCore(k, j)) {
          r = g = b = 200;
          a = Math.max(a, 0.28);
        }
        ov[o] = r;
        ov[o + 1] = g;
        ov[o + 2] = b;
        ov[o + 3] = a;
      }
    }
    return ov;
  }

  /**
   * Paint the wavefunction into img (ImageData).
   * view: "dens" |ψ|², "avg" time-averaged |ψ|², "phase" arg ψ as hue, "re" Re ψ.
   * inv: 1/(display maximum of |ψ|²); g: gamma; ov: overlay or null.
   */
  function paintField(img, re, im, avg, view, inv, g, ov) {
    const px = img.data;
    const N = re.length;
    const ia = Math.sqrt(inv);
    for (let q = 0; q < N; q++) {
      const o = q * 4;
      let r;
      let gg;
      let b;
      if (view === "re") {
        const v = clamp(re[q] * ia, -1, 1);
        const s = v < 0 ? -1 : 1;
        const l = Math.round((s * Math.abs(v) ** g * 0.5 + 0.5) * 255) * 3;
        r = DIV[l];
        gg = DIV[l + 1];
        b = DIV[l + 2];
      } else {
        const p = (view === "avg" ? avg[q] : re[q] * re[q] + im[q] * im[q]) * inv;
        if (view === "phase") {
          const h = Math.round((Math.atan2(im[q], re[q]) / (2 * Math.PI) + 0.5) * 255) * 3;
          const vv = Math.min(1, p) ** (g * 0.6);
          r = HUE[h] * vv;
          gg = HUE[h + 1] * vv;
          b = HUE[h + 2] * vv;
        } else {
          const l = Math.round(Math.min(1, p) ** g * 255) * 3;
          r = LUT[l];
          gg = LUT[l + 1];
          b = LUT[l + 2];
        }
      }
      if (ov) {
        const a = ov[o + 3];
        r = r * (1 - a) + ov[o] * a;
        gg = gg * (1 - a) + ov[o + 1] * a;
        b = b * (1 - a) + ov[o + 2] * a;
      }
      px[o] = r;
      px[o + 1] = gg;
      px[o + 2] = b;
      px[o + 3] = 255;
    }
  }

  /** Paint a density array rho (already weighted) with inferno and the overlay. */
  function paintDensity(img, rho, inv, g, ov) {
    const px = img.data;
    for (let q = 0; q < rho.length; q++) {
      const o = q * 4;
      const l = Math.round(Math.min(1, rho[q] * inv) ** g * 255) * 3;
      const a = ov[o + 3];
      px[o] = LUT[l] * (1 - a) + ov[o] * a;
      px[o + 1] = LUT[l + 1] * (1 - a) + ov[o + 1] * a;
      px[o + 2] = LUT[l + 2] * (1 - a) + ov[o + 2] * a;
      px[o + 3] = 255;
    }
  }

  /** Probability-current arrows on every 4th cell, scaled to the Fermi wavevector. */
  function drawArrows(canvas, cv, gain, kref) {
    const ctx = canvas.getContext("2d");
    const dpr = devicePixelRatio || 1;
    const W = Math.round(canvas.clientWidth * dpr);
    const H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.clearRect(0, 0, W, H);
    if (!gain) return;
    const { Nx, Ny } = cv.grid;
    const st = 4;
    const sx = W / Nx;
    const sy = H / Ny;
    ctx.strokeStyle = "rgba(255,255,255,.92)";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.lineWidth = 1.4 * dpr;
    ctx.lineCap = "round";
    for (let j = st / 2; j < Ny - 1; j += st) {
      for (let i = st / 2; i < Nx - 1; i += st) {
        const [jx, jy] = cv.current(j * Nx + i);
        const mag = Math.hypot(jx, jy);
        const L = Math.min((mag / (gain * kref)) * 80, 18) * dpr;
        if (L < 3 * dpr) continue;
        const ux = jx / mag;
        const uy = jy / mag;
        const cx = (i + 0.5) * sx;
        const cy = (j + 0.5) * sy;
        const x1 = cx + (ux * L) / 2;
        const y1 = cy + (uy * L) / 2;
        const hd = Math.min(5 * dpr, L * 0.5);
        ctx.beginPath();
        ctx.moveTo(cx - (ux * L) / 2, cy - (uy * L) / 2);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - ux * hd - uy * hd * 0.6, y1 - uy * hd + ux * hd * 0.6);
        ctx.lineTo(x1 - ux * hd + uy * hd * 0.6, y1 - uy * hd - ux * hd * 0.6);
        ctx.fill();
      }
    }
  }

  // ---------------------------------------------------------------- charts
  /** About n round tick values from a to b. */
  function ticks(a, b, n) {
    const s = (b - a) / n;
    const p = 10 ** Math.floor(Math.log10(s));
    const f = s / p;
    const st = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
    const r = [];
    for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) r.push(+v.toFixed(6));
    return r;
  }
  /** Gridlines, tick labels and axis titles as an SVG string. */
  function axes(W, H, m, xs, ys, xt, yt, xl, yl) {
    let h = "";
    for (const v of yt) h += `<line x1="${m.l}" x2="${W - m.r}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--rule)"/><text x="${m.l - 6}" y="${ys(v) + 4}" text-anchor="end">${v}</text>`;
    h += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="var(--ink)" stroke-opacity=".5"/>`;
    for (const v of xt) h += `<text x="${xs(v)}" y="${H - m.b + 18}" text-anchor="middle">${v}</text>`;
    h += `<text x="${W - m.r}" y="${H - 4}" text-anchor="end">${xl}</text><text x="${m.l}" y="${m.t - 7}">${yl}</text>`;
    return h;
  }
  const path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

  /** Band edge along the cut, with |ψ|² along the same row drawn on the energy line. */
  function cutChart(svg, o) {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    if (!W) return;
    const m = { l: 44, r: 14, t: 20, b: 34 };
    const { Vc, Lx, dx, E, Emax, pr } = o;
    const n = Vc.length;
    let pm = 0;
    for (const p of pr) if (p > pm) pm = p;
    const vmin = Math.min(0, ...Vc) - 0.08;
    const vtop = Math.min(Math.max(...Vc, E * 1.6), Emax) + 0.1;
    const xs = (x) => m.l + ((W - m.l - m.r) * x) / Lx;
    const ys = (v) => m.t + (H - m.t - m.b) * (1 - (clamp(v, vmin, vtop) - vmin) / (vtop - vmin));
    const yE = ys(E);
    const amp = (yE - m.t) * 0.9;
    const band = [];
    const dens = [];
    for (let i = 0; i < n; i++) {
      const x = xs((i + 0.5) * dx);
      band.push([x, ys(Vc[i])]);
      dens.push([x, yE - amp * (pm ? pr[i] / pm : 0)]);
    }
    const bandD = path(band);
    const densD = dens.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join("");
    svg.innerHTML =
      axes(W, H, m, xs, ys, ticks(0, Lx, W < 520 ? 4 : 8), ticks(vmin, vtop, 4), "x (nm)", "E (eV)") +
      `<path d="${bandD}L${xs(Lx)},${H - m.b}L${m.l},${H - m.b}Z" fill="var(--ink)" opacity=".07"/>` +
      `<path d="M${m.l},${yE}${densD}L${W - m.r},${yE}Z" fill="var(--accent)" opacity=".2"/><path d="M${m.l},${yE}${densD}" fill="none" stroke="var(--accent)" stroke-width="1.4"/>` +
      `<path d="${bandD}" fill="none" stroke="var(--ink)" stroke-width="2"/>` +
      `<line x1="${m.l}" x2="${W - m.r}" y1="${yE}" y2="${yE}" stroke="var(--ink)" stroke-dasharray="4 4" stroke-width="1"/>` +
      `<text x="${W - m.r - 4}" y="${yE + 16}" text-anchor="end" style="fill:var(--ink)">E = ${E.toFixed(2)} eV</text>` +
      `<text class="s" x="${m.l + 6}" y="${H - m.b - 8}">E<tspan font-size="9" dy="3">c</tspan><tspan dy="-3"> band edge; |ψ|² drawn on the energy line</tspan></text>`;
  }

  /** T(E) along the cut with the present energy marked. Returns T at that energy. */
  function transmissionChart(svg, curve, Emax, E) {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    if (!W) return 0;
    const m = { l: 38, r: 14, t: 20, b: 34 };
    const xs = (e) => m.l + ((W - m.l - m.r) * e) / Emax;
    const ys = (t) => m.t + (H - m.t - m.b) * (1 - t);
    const d = path(curve.map(([e, t]) => [xs(e), ys(t)]));
    const xe = xs(Math.min(E, Emax));
    let Tnow = 0;
    for (const [e, t] of curve) if (e <= E) Tnow = t;
    const right = xe > W * 0.7;
    svg.innerHTML =
      axes(W, H, m, xs, ys, ticks(0, Emax, W < 380 ? 3 : 5), [0, 0.5, 1], "E (eV)", "T(E)") +
      `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.6"/>` +
      `<line x1="${xe}" x2="${xe}" y1="${m.t}" y2="${H - m.b}" stroke="var(--accent)" stroke-width="1.4"/>` +
      `<text x="${xe + (right ? -6 : 6)}" y="${m.t + 12}" text-anchor="${right ? "end" : "start"}" style="fill:var(--accent)">T = ${Tnow.toFixed(2)}</text>`;
    return Tnow;
  }

  const PAL = ["var(--ink)", "var(--accent)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)", "var(--c7)", "var(--c8)", "var(--c9)"];
  const uA = (v) => v * 1e6;
  const subTspan = (t) => t.replace(/_([\w,]+)/, (m, s) => `<tspan dy="3" font-size="9">${s}</tspan><tspan dy="-3"> </tspan>`);

  /** Stacked waveform strips over one period. Returns the x scale for the cursor and scrubbing. */
  function waveChart(svg, d, strips) {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    if (!W || !d) return null;
    const m = { l: 58, r: 12, t: 6, b: 28 };
    const gap = 14;
    const P = d.P;
    const N = EI.NSAMP;
    const xs = (t) => m.l + ((W - m.l - m.r) * t) / P;
    const sh = (H - m.t - m.b - gap * (strips.length - 1)) / strips.length;
    let h = "";
    strips.forEach((S, k) => {
      const top = m.t + k * (sh + gap);
      const cur = S.u === "µA";
      const f = cur ? uA : (v) => v;
      let lo = 1e9;
      let hi = -1e9;
      for (const [key] of S.s) for (const v of d[key]) {
        lo = Math.min(lo, f(v));
        hi = Math.max(hi, f(v));
      }
      if (hi - lo < 1e-6) {
        hi += 0.5;
        lo -= 0.5;
      }
      const d0 = lo;
      const d1 = hi;
      const pad = hi - lo;
      lo -= pad * 0.1;
      hi += pad * 0.5;
      const ys = (v) => top + sh * (1 - (f(v) - lo) / (hi - lo));
      const yv = (v) => top + sh * (1 - (v - lo) / (hi - lo));
      const fmt = (v) => (cur ? v.toFixed(Math.abs(v) < 10 ? 1 : 0) : v.toFixed(d1 - d0 < 0.2 ? 3 : 2));
      h += `<line x1="${m.l}" x2="${W - m.r}" y1="${top + sh}" y2="${top + sh}" stroke="var(--rule)"/><text x="${m.l - 6}" y="${yv(d1) + 4}" text-anchor="end">${fmt(d1)}</text><text x="${m.l - 6}" y="${yv(d0) + 4}" text-anchor="end">${fmt(d0)}</text>`;
      if (cur && lo < 0 && hi > 0) h += `<line x1="${m.l}" x2="${W - m.r}" y1="${yv(0)}" y2="${yv(0)}" stroke="var(--rule)" stroke-dasharray="2 3"/>`;
      let lx = m.l + 8;
      S.s.forEach(([key, name], si) => {
        let p = "";
        for (let i = 0; i <= N; i++) p += `${i ? "L" : "M"}${xs((i / N) * P).toFixed(1)},${ys(d[key][i]).toFixed(1)}`;
        const c = S.s.length === 1 ? PAL[k % 2] : PAL[si % PAL.length];
        const dash = /^C_/.test(key);
        h += `<path d="${p}" fill="none" stroke="${c}" stroke-width="${dash ? 1.2 : 1.7}" ${dash ? 'stroke-dasharray="4 3"' : ""}/><text x="${lx}" y="${top + 12}" style="fill:${c};font-weight:500">${subTspan(name)}</text>`;
        lx += 22 + 7 * name.replace(/_/, "").length;
      });
      h += `<text x="${lx}" y="${top + 12}">${cur ? "(µA)" : "(V)"}</text>`;
    });
    for (const v of ticks(0, P, W < 480 ? 3 : 6).filter((v) => v < P * 0.9)) h += `<text x="${xs(v)}" y="${H - m.b + 18}" text-anchor="middle">${+v.toFixed(1)}</text>`;
    h += `<text x="${W - m.r}" y="${H - 2}" text-anchor="end">t (ps)</text><line id="wcur" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" stroke="var(--accent)" stroke-width="1.5"/>`;
    svg.innerHTML = h;
    return { xs, m };
  }

  /** Output characteristics of one transistor, its path through the cycle and the load line. */
  function ivChart(svg, o) {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    if (!W) return null;
    const { isP, tab, Wd, VDD, traj, RD } = o;
    const m = { l: 48, r: W < 420 ? 12 : 78, t: 16, b: 34 };
    const vg = [0.4, 0.55, 0.7, 0.85, 1].map((f) => f * VDD);
    const curves = vg.map((g) => {
      const a = [];
      for (let i = 0; i <= 60; i++) {
        const v = (VDD * i) / 60;
        a.push([v, uA(Wd * EI.Il(tab, g, v))]);
      }
      return a;
    });
    const Imax = Math.max(...curves.flat().map((a) => a[1]), ...traj.map((a) => a[1])) * 1.08 || 1;
    const xs = (v) => m.l + ((W - m.l - m.r) * v) / VDD;
    const ys = (i) => m.t + (H - m.t - m.b) * (1 - i / Imax);
    let h = `<defs><clipPath id="ivc"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>` +
      axes(W, H, m, xs, ys, ticks(0, VDD, W < 420 ? 3 : 5), ticks(0, Imax, 4), isP ? "V_SD (V)" : "V_DS (V)", isP ? "|I_D| (µA)" : "I_D (µA)");
    let lastY = -99;
    curves.forEach((c, k) => {
      h += `<path d="${path(c.map(([v, i]) => [xs(v), ys(i)]))}" fill="none" stroke="var(--ink)" stroke-width="1.2" opacity="${0.3 + 0.15 * k}"/>`;
      const y = ys(c[60][1]);
      if (W >= 420 && c[60][1] > Imax * 0.06 && Math.abs(y - lastY) > 14) {
        h += `<text x="${W - m.r + 6}" y="${y + 4}">${isP ? "V_SG" : "V_GS"} ${vg[k].toFixed(2)}</text>`;
        lastY = y;
      }
    });
    if (RD) h += `<line clip-path="url(#ivc)" x1="${xs(0)}" y1="${ys(uA(VDD / (RD * 1e3)))}" x2="${xs(VDD)}" y2="${ys(0)}" stroke="var(--c3)" stroke-dasharray="6 4" stroke-width="1.4"/><text x="${xs(VDD * 0.55)}" y="${ys(uA((VDD * 0.45) / (RD * 1e3))) - 8}" style="fill:var(--c3)">load line</text>`;
    h += `<path d="${path(traj.map(([v, i]) => [xs(v), ys(i)]))}" fill="none" stroke="var(--accent)" stroke-width="2.2" opacity=".5"/><circle id="ivpt" r="5.5" style="fill:var(--accent);stroke:var(--paper);stroke-width:2"/>`;
    svg.innerHTML = h.replace(/(V|I)_(SD|DS|SG|GS|D)/g, (a, b, c) => `${b}<tspan dy="3" font-size="9">${c}</tspan><tspan dy="-3"></tspan>`);
    return { xs, ys };
  }

  // ---------------------------------------------------------------- schematics
  const sb = (a, b) => `${a}<tspan dy="3" font-size="9">${b}</tspan><tspan dy="-3"> </tspan>`;
  function fet(x, y0, y1, p, id) {
    const ym = (y0 + y1) / 2;
    return `<g class="fet" data-d="${id}" tabindex="0" role="button" aria-label="Look inside the ${p ? "PMOS" : "NMOS"} transistor"><rect x="${x - 40}" y="${y0 - 8}" width="70" height="${y1 - y0 + 16}" fill="transparent" stroke="none"/>
 <line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" class="w"/><line x1="${x - 8}" y1="${y0 + 4}" x2="${x - 8}" y2="${y1 - 4}" class="w"/>${p ? `<circle cx="${x - 13}" cy="${ym}" r="4.5" class="w" style="fill:var(--paper)"/>` : ""}</g>`;
  }
  const chip = (x, y, id, t, lab) => `<g class="fet chip" data-d="${id}" tabindex="0" role="button" aria-label="Look inside ${lab}"><rect class="w" x="${x}" y="${y}" width="18" height="16" style="fill:var(--paper)"/><text x="${x + 9}" y="${y + 12}" text-anchor="middle" font-size="11">${t}</text></g>`;
  const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="3" style="fill:var(--ink)"/>`;

  // Each builder returns the SVG, its viewBox and the branches electrons flow along: [path, current key].
  const SCHEMATICS = {
    inverter: () => ({
      vb: "0 0 360 300",
      svg: `<path class="w" d="M180,22 H262 M222,22 V68 H200 M200,102 H222 V198 H200 M200,232 H222 V278 M180,278 H300 M230,286 H250 M235,292 H245 M182.5,85 H120 M192,215 H120 M120,85 V215 M120,150 H50 M222,150 H330 M285,150 V196 M268,196 H302 M268,204 H302 M285,204 V278"/>
 ${fet(200, 64, 106, true, "p")}${fet(200, 194, 236, false, "n")}<circle cx="46" cy="150" r="4" class="w"/><circle cx="334" cy="150" r="4" class="w"/>${dot(222, 150)}${dot(120, 150)}${dot(285, 150)}
 <text x="186" y="14">${sb("V", "DD")}</text><text x="232" y="84">${sb("M", "p")}</text><text class="v" x="232" y="100" id="tI1"></text><text x="232" y="214">${sb("M", "n")}</text><text class="v" x="232" y="230" id="tI0"></text>
 <text x="16" y="134">${sb("V", "in")}</text><text class="v" x="16" y="174" id="tVin"></text><text x="346" y="134" text-anchor="end">${sb("V", "out")}</text><text class="v" x="346" y="174" text-anchor="end" id="tVout"></text><text x="308" y="230">${sb("C", "L")}</text>`,
      br: [["M222,22 V68 H200 V102 H222 V150", "I_p"], ["M222,150 V198 H200 V232 H222 V278", "I_n"], ["M222,150 H285 V196", "C_out"], ["M285,204 V278", "C_out"]],
    }),
    "cs-amp": () => ({
      vb: "0 0 360 300",
      svg: `<path class="w" d="M180,22 H262 M222,22 V40 L232,45 L212,55 L232,65 L212,75 L232,85 L212,95 L222,100 V178 H200 M200,212 H222 V278 M100,278 H300 M190,286 H210 M195,292 H205 M192,195 H110 V222 M110,250 V278 M222,130 H330 M285,130 V186 M268,186 H302 M268,194 H302 M285,194 V278"/>
 ${fet(200, 174, 216, false, "n")}<circle cx="110" cy="236" r="14" class="w"/><path class="w" d="M102,236 q4,-7 8,0 t8,0"/><circle cx="334" cy="130" r="4" class="w"/>${dot(222, 130)}${dot(285, 130)}
 <text x="186" y="14">${sb("V", "DD")}</text><text x="240" y="64">${sb("R", "D")}</text><text class="v" x="240" y="80" id="tI1"></text><text x="232" y="194">${sb("M", "n")}</text><text class="v" x="232" y="250" id="tI0"></text>
 <text x="14" y="200">${sb("V", "B")} + ${sb("v", "in")}</text><text class="v" x="14" y="216" id="tVin"></text><text x="346" y="118" text-anchor="end">${sb("V", "out")}</text><text class="v" x="346" y="154" text-anchor="end" id="tVout"></text><text x="308" y="220">${sb("C", "L")}</text>`,
      br: [["M222,22 V40 L232,45 L212,55 L232,65 L212,75 L232,85 L212,95 L222,100 V130", "T0"], ["M222,130 V178 H200 V212 H222 V278", "I_n"], ["M222,130 H285 V186", "C_out"], ["M285,194 V278", "C_out"]],
    }),
    ring: (p) => {
      const N = p.N;
      const S = N > 5 ? 58 : 70;
      const X = (k) => 30 + k * S;
      const Wv = X(N) + 20;
      let s = "";
      let w = "";
      const br = [];
      for (let k = 0; k < N; k++) {
        const x = X(k);
        const o = x + 40;
        const nx = k < N - 1 ? X(k + 1) : null;
        s += `<polygon class="w" points="${x},72 ${x},108 ${x + 30},90"/><circle class="w" cx="${x + 34}" cy="90" r="4" style="fill:var(--paper)"/>${chip(x + 4, 46, "p" + k, "p", `the stage ${k + 1} PMOS`)}${chip(x + 4, 118, "n" + k, "n", `the stage ${k + 1} NMOS`)}`;
        if (nx !== null) {
          w += `M${o - 2},90 H${nx} `;
          br.push([`M${o - 2},90 H${nx}`, "C_v" + k]);
          s += `<circle cx="${(o + nx) / 2}" cy="90" r="2.5" style="fill:var(--ink)"/><text x="${(o + nx) / 2}" y="82" text-anchor="middle">${sb("V", k + 1)}</text>`;
        } else {
          const d = `M${o - 2},90 H${Wv - 8} V156 H12 V90 H${X(0)}`;
          w += d;
          br.push([d, "C_v" + k]);
          s += `<text x="${Wv - 12}" y="82" text-anchor="end">${sb("V", k + 1)}</text>`;
        }
      }
      return { vb: `0 0 ${Wv} 170`, svg: `<path class="w" d="${w}"/>` + s, br };
    },
    sram: () => ({
      vb: "0 0 400 300",
      svg: `<path class="w" d="M20,40 H380 M40,40 V280 M360,40 V280 M150,110 V190 M250,110 V190 M150,110 H172 M214,110 H250 M250,190 H232 M186,190 H150 M86,158 V170 H40 M114,158 V170 H150 M100,150 V40 M286,158 V170 H250 M314,158 V170 H360 M300,150 V40"/>
 <polygon class="w" points="172,92 172,128 204,110"/><circle class="w" cx="208" cy="110" r="4" style="fill:var(--paper)"/><polygon class="w" points="232,172 232,208 200,190"/><circle class="w" cx="196" cy="190" r="4" style="fill:var(--paper)"/>
 ${chip(179, 70, "puR", "p", "the right pull-up")}${chip(179, 132, "pdR", "n", "the right pull-down")}${chip(205, 152, "puL", "p", "the left pull-up")}${chip(205, 214, "pdL", "n", "the left pull-down")}
 <g class="fet" data-d="axL" tabindex="0" role="button" aria-label="Look inside the left access transistor"><rect x="80" y="138" width="40" height="28" fill="transparent" stroke="none"/><path class="w" d="M88,150 H112 M86,158 H114"/></g>
 <g class="fet" data-d="axR" tabindex="0" role="button" aria-label="Look inside the right access transistor"><rect x="280" y="138" width="40" height="28" fill="transparent" stroke="none"/><path class="w" d="M288,150 H312 M286,158 H314"/></g>
 ${dot(150, 170)}${dot(250, 170)}${dot(100, 40)}${dot(300, 40)}${dot(40, 170)}${dot(360, 170)}
 <text x="24" y="32">WL</text><text x="40" y="296" text-anchor="middle">BL</text><text x="360" y="296" text-anchor="middle">BL̄</text><text x="144" y="104" text-anchor="end">Q</text><text class="v" x="144" y="122" text-anchor="end" id="tQ"></text><text x="256" y="104">Q̄</text><text class="v" x="256" y="122" id="tQB"></text>
 <text class="v" x="48" y="252" id="tBL"></text><text class="v" x="352" y="252" text-anchor="end" id="tBLB"></text><text class="v" x="100" y="192" text-anchor="middle" id="tIL"></text><text class="v" x="300" y="192" text-anchor="middle" id="tIR"></text><text x="80" y="150" text-anchor="end" font-size="10">AX</text><text x="320" y="150" font-size="10">AX</text>`,
      br: [["M40,60 V170 H86 V158 H114 V170 H150", "I_axL"], ["M360,60 V170 H314 V158 H286 V170 H250", "I_axR"]],
    }),
  };

  /** Points along an SVG path every unit of length, sampled once so dots need no layout queries per frame. */
  function samplePath(el) {
    const L = el.getTotalLength();
    const n = Math.max(2, Math.ceil(L) + 1);
    const pts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = el.getPointAtLength(Math.min(L, i));
      pts[2 * i] = p.x;
      pts[2 * i + 1] = p.y;
    }
    return { L, pts };
  }
  function pointAt(b, d) {
    const i = Math.min(b.pts.length / 2 - 2, Math.max(0, Math.floor(d)));
    const u = Math.min(1, d - i);
    return [b.pts[2 * i] + (b.pts[2 * i + 2] - b.pts[2 * i]) * u, b.pts[2 * i + 1] + (b.pts[2 * i + 3] - b.pts[2 * i + 1]) * u];
  }

  Object.assign(EI, {
    MAT, LUT, DIV, HUE, colourBar, materialOverlay, paintField, paintDensity, drawArrows,
    ticks, axes, cutChart, transmissionChart, waveChart, ivChart, PAL, SCHEMATICS, samplePath, pointAt,
  });
})((globalThis.EI = globalThis.EI || {}));
