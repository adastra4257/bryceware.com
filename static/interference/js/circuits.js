/* Electron Interference Explorer: transistors in circuits.
 *
 * 1. A ballistic transistor. Its channel is the same 2D cross-section the
 *    quantum view shows, and its current is the Landauer integral
 *      I = (2q/h)(W/π) ∫ T(E) k(E) [f_S(E) − f_D(E)] dE,
 *    with T(E) from the 1D Green's function along the channel surface.
 *    Currents are tabulated once on a 33 × 33 (V_GS, V_DS) grid.
 * 2. A small SPICE-style transient solver: nodal current balance with
 *    backward Euler and Newton iteration on those tables.
 * 3. Four circuits, their schematics' data and the numbers they report.
 * 4. The quantum view: electrons injected from source and drain at several
 *    energies into the selected transistor's channel at its present bias.
 */
"use strict";
(function (EI) {
  const { C, HB, VOX, KB, G0, sig, box, clamp, T1 } = EI;

  // -------------------------------------------------------------- the transistor
  // Cross-section: 64 × 32 nm, gate from x = 22 to 42 nm, Si surface at y = 6 nm,
  // source/drain junction depth 18 nm; electrons are injected at y = 12 nm over an 11 nm FWHM.
  const CX = { Lx: 64, Ly: 32, Nx: 128, Ny: 64, g0: 22, g1: 42, si: 6, jd: 18, yb: 12, wb: 11 };

  const model = {
    kT: 0.02585, // eV, 300 K
    tabN: null, // NMOS current table, A per nm of width
    tabP: null, // PMOS (holes, m* = 0.49 m₀)
  };
  const setTemperature = (K) => (model.kT = KB * K);
  const fermi = (e) => 1 / (1 + Math.exp(e / model.kT));
  // Fermi level above the source band edge: 50 meV for m* = 0.26 m₀, scaling as 1/m at equal doping
  const efOf = (m) => (0.05 * 0.26) / m;
  // top-of-barrier rule: −0.6 eV per volt of gate, −0.1 eV per volt of drain (DIBL)
  const phiB = (VG, VD) => clamp(0.5 - 0.6 * VG - 0.1 * VD, -0.2, 0.7);

  /** Band edge (eV) of the transistor cross-section at (x, y) for gate and drain voltages VG, VD. */
  function cPot(x, y, VG, VD) {
    const gx = box(x, CX.g0, CX.g1, 1.2);
    const Vsi = phiB(VG, VD) * gx - VD * sig(x - CX.g1, 1.2) + Math.max(0.3 * (1 - Math.exp(-Math.max(y - CX.si, 0) / 8)) * gx, 0.5 * sig(y - CX.jd, 1.2));
    const s = sig(y - CX.si, 0.15);
    return (x > CX.g0 && x < CX.g1 && y < CX.si - 1 ? 4 : VOX) * (1 - s) + Vsi * s;
  }
  /** Material id at (x, y); p swaps the doping for a PMOS. */
  function cMat(x, y, p) {
    if (y < CX.si - 1 && x > CX.g0 && x < CX.g1) return 2;
    if (y < CX.si) return 1;
    const sd = (x < CX.g0 || x > CX.g1) && y < CX.jd;
    return p ? (sd ? 5 : 4) : sd ? 4 : 5;
  }

  /** Lowest vertical subband under the gate centre, by Sturm-sequence bisection,
   *  so the 1D current sees the same confinement as the 2D picture. */
  function subband(VG, VD, m) {
    const xc = (CX.g0 + CX.g1) / 2;
    const dy = 0.5;
    const ys = [];
    for (let y = CX.si - 2; y < CX.Ly; y += dy) ys.push(cPot(xc, y, VG, VD));
    const t0 = C / (m * dy * dy);
    // number of eigenvalues of the tridiagonal Hamiltonian below l
    const count = (l) => {
      let q = 1;
      let c = 0;
      for (let i = 0; i < ys.length; i++) {
        q = ys[i] + 2 * t0 - l - (i ? (t0 * t0) / q : 0);
        if (q === 0) q = 1e-12;
        if (q < 0) c++;
      }
      return c;
    };
    let a = Math.min(...ys);
    let b = a + 1.5;
    for (let i = 0; i < 40; i++) {
      const mm = (a + b) / 2;
      if (count(mm) > 0) b = mm;
      else a = mm;
    }
    return (a + b) / 2;
  }

  const BAND_MIN = 2; // eV: lattice band width needed to cover V_DS up to 1.6 V plus the Fermi tail
  /** Ballistic drain current per nm of width (A/nm) at VG, VD ≥ 0 for carrier mass m. */
  function devI(VG, VD, m) {
    // A tight-binding chain only carries energies within a band 4t = 4C/(m·dx²) wide.
    // The drain sits V_DS below the source, so the band must span the whole bias
    // range or the current drops to zero at high V_DS. Refine the cut until it does
    // (128 points for electrons; 256 for the heavier holes).
    let n = CX.Nx;
    while ((4 * C) / (m * (CX.Lx / n) ** 2) < BAND_MIN) n *= 2;
    const dx = CX.Lx / n;
    const Vc = new Float64Array(n);
    const EF = efOf(m);
    const xc = (CX.g0 + CX.g1) / 2;
    const dq = subband(VG, VD, m) - cPot(xc, CX.si + 1, VG, VD); // confinement energy
    let phi = -9; // top of the barrier
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * dx;
      Vc[i] = cPot(x, CX.si + 1, VG, VD) + dq * box(x, CX.g0, CX.g1, 1.2);
      if (x > CX.g0 && x < CX.g1 && Vc[i] > phi) phi = Vc[i];
    }
    const kT = model.kT;
    const t0 = C / (m * dx * dx);
    const lo = Math.max(1e-4, EF - VD - 14 * kT, phi - 0.15);
    const hi = EF + 14 * kT;
    if (lo >= hi) return 0;
    const N = 80;
    const dE = (hi - lo) / N;
    let s = 0;
    for (let i = 0; i < N; i++) {
      const E = lo + (i + 0.5) * dE;
      const df = fermi(E - EF) - fermi(E - EF + VD);
      if (Math.abs(df) < 1e-12) continue;
      s += T1(E, Vc, t0) * Math.sqrt((E * m) / C) * df * dE; // k(E) = √(Em*/C) counts the transverse modes
    }
    return (G0 / Math.PI) * s;
  }

  const TBN = 33; // table points per axis
  const TBS = 0.05; // table step, V
  /** One row of a current table (fixed V_GS index a). */
  function tableRow(t, a, m) {
    for (let b = 0; b < TBN; b++) t[a * TBN + b] = devI(a * TBS, b * TBS, m);
  }
  function makeTable(m) {
    const t = new Float64Array(TBN * TBN);
    for (let a = 0; a < TBN; a++) tableRow(t, a, m);
    return t;
  }
  /** Both tables at once, synchronously (used by the tests). */
  function buildTables() {
    model.tabN = makeTable(0.26);
    model.tabP = makeTable(0.49);
  }
  /** Both tables a row at a time, yielding between rows so the page stays responsive.
   *  Calls onProgress(fraction) and resolves when done. A newer call cancels an older one. */
  let tableJob = 0;
  function buildTablesAsync(onProgress) {
    const job = ++tableJob;
    const tn = new Float64Array(TBN * TBN);
    const tp = new Float64Array(TBN * TBN);
    const rows = [];
    for (let a = 0; a < TBN; a++) rows.push([tn, a, 0.26]);
    for (let a = 0; a < TBN; a++) rows.push([tp, a, 0.49]);
    let i = 0;
    return new Promise((resolve) => {
      const chunk = () => {
        if (job !== tableJob) return resolve(false);
        const t0 = performance.now();
        while (i < rows.length && performance.now() - t0 < 12) tableRow(...rows[i++]);
        if (onProgress) onProgress(i / rows.length);
        if (i < rows.length) setTimeout(chunk, 0);
        else {
          model.tabN = tn;
          model.tabP = tp;
          resolve(true);
        }
      };
      chunk();
    });
  }

  /** Bilinear lookup in a current table; I(VG, VD < 0) = −I(VG − VD, −VD) by source–drain symmetry. */
  function Il(t, VG, VD) {
    if (VD < 0) return -Il(t, VG - VD, -VD);
    const g = clamp(VG / TBS, 0, TBN - 1.0001);
    const d = clamp(VD / TBS, 0, TBN - 1.0001);
    const a = g | 0;
    const b = d | 0;
    const u = g - a;
    const v = d - b;
    const i = a * TBN + b;
    return (t[i] * (1 - u) + t[i + TBN] * u) * (1 - v) + (t[i + 1] * (1 - u) + t[i + TBN + 1] * u) * v;
  }

  // -------------------------------------------------------------- circuit engine
  // Node voltages X solve  C_i dV_i/dt + Σ(device currents out of i) + Σ G(V_i − V_tie) = 0
  // with backward Euler in time and Newton iteration (numeric Jacobian) at each step.

  /** Current through a transistor (A): NMOS drain→source, PMOS source→drain. */
  function fetI(dv, Vg, Vd, Vs, p) {
    const W = p[dv.W];
    return dv.t === "n" ? W * Il(model.tabN, Vg - Vs, Vd - Vs) : W * Il(model.tabP, Vs - Vg, Vs - Vd);
  }

  /** Residual of the node equations. Capacitances in fF, times in ps. */
  function resid(X, Vo, Cs, dt, src, ties, devs, idx, p) {
    const n = X.length;
    const F = new Float64Array(n);
    const val = (k) => {
      const i = idx[k];
      return i !== undefined ? X[i] : k === "0" ? 0 : k === "VDD" ? p.VDD : src[k];
    };
    if (Cs) for (let i = 0; i < n; i++) F[i] = ((Cs[i] * 1e-3) / dt) * (X[i] - Vo[i]);
    for (const dv of devs) {
      const I = fetI(dv, val(dv.g), val(dv.d), val(dv.s), p);
      const a = dv.t === "n" ? dv.d : dv.s;
      const b = dv.t === "n" ? dv.s : dv.d;
      if (idx[a] !== undefined) F[idx[a]] += I;
      if (idx[b] !== undefined) F[idx[b]] -= I;
    }
    for (const [nd, tg, G] of ties) {
      const i = idx[nd];
      if (!G || i === undefined) continue;
      F[i] += G * (X[i] - (typeof tg === "number" ? tg : val(tg)));
    }
    return F;
  }

  /** Gaussian elimination with partial pivoting. */
  function solveLin(A, b) {
    const n = b.length;
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let pv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r;
      [M[c], M[pv]] = [M[pv], M[c]];
      const d = M[c][c] || 1e-18;
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / d;
        if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Float64Array(n);
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
      x[r] = s / (M[r][r] || 1e-18);
    }
    return x;
  }

  /** One backward-Euler step: Newton on the residual, steps limited to 0.2 V. */
  function newton(Vo, Cs, dt, src, ties, devs, idx, p) {
    const X = Float64Array.from(Vo);
    const n = X.length;
    for (let it = 0; it < 12; it++) {
      const F = resid(X, Vo, Cs, dt, src, ties, devs, idx, p);
      const J = [];
      for (let i = 0; i < n; i++) J.push(new Float64Array(n));
      for (let j = 0; j < n; j++) {
        const h = 1e-4;
        X[j] += h;
        const Fh = resid(X, Vo, Cs, dt, src, ties, devs, idx, p);
        X[j] -= h;
        for (let i = 0; i < n; i++) J[i][j] = (Fh[i] - F[i]) / h;
      }
      const dx = solveLin(J, F);
      let mx = 0;
      for (let i = 0; i < n; i++) {
        const d = clamp(dx[i], -0.2, 0.2);
        X[i] -= d;
        mx = Math.max(mx, Math.abs(d));
      }
      if (mx < 1e-7) break;
    }
    return X;
  }

  /** DC solution of a one-node circuit for the given sources, by bisection. */
  function dc1(cir, src, p) {
    const nodes = cir.nodes(p);
    const idx = { [nodes[0]]: 0 };
    const devs = cir.devs(p);
    const ties = cir.ties(0, p);
    let a = -0.1;
    let b = p.VDD + 0.1;
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (resid([m], null, null, 1, src, ties, devs, idx, p)[0] < 0) a = m;
      else b = m;
    }
    return (a + b) / 2;
  }

  const NSAMP = 600; // samples per displayed period

  /** First time (ps) the sampled waveform a crosses level lv, rising (up) or falling. */
  function cross(d, a, lv, up) {
    for (let i = 0; i < NSAMP; i++) {
      const x = a[i] - lv;
      const y = a[i + 1] - lv;
      if (up ? x < 0 && y >= 0 : x > 0 && y <= 0) return ((i + x / (x - y)) / NSAMP) * d.P;
    }
    return null;
  }
  const ramp = (u, a, b, r) => clamp(Math.min((u - a) / r, (b - u) / r), 0, 1);

  // -------------------------------------------------------------- the circuits
  // Each circuit:
  //   params        [key, label, min, max, step, default, unit]
  //   nodes(p)      unknown node names; C(p) their capacitances (fF); init(p) starting voltages
  //   ties(t, p)    [node, target node or voltage, conductance S] resistors and drivers
  //   src(t, p)     named source voltages at time t (ps)
  //   devs(p)       transistors {id, t: "n"|"p", g, d, s, W: width parameter, lab}
  //   strips(p)     waveform panels: unit and [key, name] series
  //   texts         schematic readouts [svg id, key, "V"|"I"]
  //   measure(d, p) the numbers the circuit reports; describe(m, p) the sentence
  //   sel           transistor selected at first; free: runs without an input (ring); load: draw R_D's load line
  const CIRCUITS = {
    inverter: {
      name: "CMOS inverter", sel: "n",
      params: [["VDD", "Supply V_DD", 0.5, 1.5, 0.01, 1, "V"], ["P", "Input period", 40, 1000, 10, 200, "ps"], ["tr", "Input rise and fall time", 2, 100, 1, 20, "ps"], ["CL", "Load capacitance C_L", 0.2, 10, 0.1, 1, "fF"], ["Wn", "NMOS width W_n", 40, 500, 10, 100, "nm"], ["Wp", "PMOS width W_p", 40, 800, 10, 200, "nm"]],
      nodes: () => ["out"],
      C: (p) => [p.CL],
      init: (p) => [p.VDD],
      ties: () => [],
      src: (t, p) => {
        const P = p.P;
        const r = Math.min(p.tr, P * 0.2);
        const x = ((t % P) + P) % P;
        return { in: p.VDD * clamp(Math.min((x - 0.1 * P) / r, 1 - (x - 0.6 * P) / r), 0, 1) };
      },
      devs: () => [{ id: "n", t: "n", g: "in", d: "out", s: "0", W: "Wn", lab: "the NMOS" }, { id: "p", t: "p", g: "in", d: "out", s: "VDD", W: "Wp", lab: "the PMOS" }],
      strips: () => [{ u: "V", s: [["in", "V_in"]] }, { u: "V", s: [["out", "V_out"]] }, { u: "µA", s: [["I_n", "I_n"], ["I_p", "I_p"], ["C_out", "I_C"]] }],
      texts: [["tVin", "in", "V"], ["tVout", "out", "V"], ["tI0", "I_n", "I"], ["tI1", "I_p", "I"]],
      hint: "Dots are electrons in the wires, moving opposite to conventional current, at a speed proportional to the current.",
      measure(d, p) {
        let a = 0;
        let b = p.VDD;
        for (let i = 0; i < 40; i++) {
          const m = (a + b) / 2;
          if (dc1(this, { in: m }, p) > m) a = m;
          else b = m;
        }
        const h2 = p.VDD / 2;
        const ir = cross(d, d.in, h2, true);
        const of = cross(d, d.out, h2, false);
        const iff = cross(d, d.in, h2, false);
        const or = cross(d, d.out, h2, true);
        let e = 0;
        for (let i = 0; i < NSAMP; i++) e += (d.I_p[i] * d.P) / NSAMP;
        e *= p.VDD * 1e3;
        return { VM: (a + b) / 2, tpHL: ir != null && of != null ? of - ir : null, tpLH: iff != null && or != null ? or - iff : null, energy: e, CV2: p.CL * p.VDD ** 2 };
      },
      describe(m) {
        const f = (v) => (v == null ? "—" : v.toFixed(1) + " ps");
        return `Switching threshold V<sub>M</sub> = ${m.VM.toFixed(3)} V · delay t<sub>pHL</sub> = ${f(m.tpHL)}, t<sub>pLH</sub> = ${f(m.tpLH)} · energy drawn from V<sub>DD</sub> per cycle ${m.energy.toFixed(2)} fJ (C<sub>L</sub>V<sub>DD</sub>² = ${m.CV2.toFixed(2)} fJ)`;
      },
      note: [
        "Each period the input steps from 0 to V_DD and back. With the input low, the NMOS source barrier stands well above the Fermi level: its source electrons reflect and the channel stays dark. The PMOS is fully on and holds the output at V_DD.",
        "As the input crosses the switching threshold, both barriers are briefly low and current runs straight from V_DD to ground: the short-circuit spike in the current trace. The NMOS then discharges C_L. Select it and watch electrons pour over the lowered barrier into the drain, interfering with their own reflections off the drain junction. On the falling edge the PMOS recharges C_L with holes.",
        "Drop the temperature to 4 K and the injected electrons share almost one energy, so the fringes in the channel sharpen. At 300 K each sampled energy makes a different fringe pattern and their sum blurs. Thermal smearing is one reason real circuits behave classically; phonon scattering, not modelled here, is the other.",
      ],
      ref: "Hu, Modern Semiconductor Devices for ICs, ch. 7 (CMOS inverter, propagation delay, power); Sze, Physics of Semiconductor Devices, ch. 6.",
    },
    "cs-amp": {
      name: "Common-source amplifier", sel: "n", load: true,
      params: [["VDD", "Supply V_DD", 0.5, 1.5, 0.01, 1, "V"], ["VB", "Gate bias V_B", 0.2, 1.2, 0.005, 0.7, "V"], ["va", "Input amplitude v_in", 0.002, 0.2, 0.001, 0.02, "V"], ["RD", "Drain resistor R_D", 1, 200, 1, 20, "kΩ"], ["P", "Input period", 40, 2000, 10, 400, "ps"], ["CL", "Load capacitance C_L", 0.1, 10, 0.1, 0.5, "fF"], ["Wn", "NMOS width W_n", 40, 500, 10, 100, "nm"]],
      nodes: () => ["out"],
      C: (p) => [p.CL],
      init: (p) => [p.VDD / 2],
      ties: (t, p) => [["out", "VDD", 1 / (p.RD * 1e3)]],
      src: (t, p) => ({ in: p.VB + p.va * Math.sin((2 * Math.PI * t) / p.P) }),
      devs: () => [{ id: "n", t: "n", g: "in", d: "out", s: "0", W: "Wn", lab: "the NMOS" }],
      strips: () => [{ u: "V", s: [["in", "v_G"]] }, { u: "V", s: [["out", "V_out"]] }, { u: "µA", s: [["I_n", "I_D"], ["T0", "I_R"], ["C_out", "I_C"]] }],
      texts: [["tVin", "in", "V"], ["tVout", "out", "V"], ["tI0", "I_n", "I"], ["tI1", "T0", "I"]],
      hint: "Dots are electrons in the wires, moving opposite to conventional current, at a speed proportional to the current.",
      measure(d, p) {
        const tab = model.tabN;
        const VQ = dc1(this, { in: p.VB }, p);
        const I = p.Wn * Il(tab, p.VB, VQ);
        const e = 0.005;
        const gm = (p.Wn * (Il(tab, p.VB + e, VQ) - Il(tab, p.VB - e, VQ))) / (2 * e);
        const gds = (p.Wn * (Il(tab, p.VB, VQ + e) - Il(tab, p.VB, VQ - e))) / (2 * e);
        const Av = -gm / (gds + 1 / (p.RD * 1e3));
        const measured = -(Math.max(...d.out) - Math.min(...d.out)) / (2 * p.va);
        return { VQ, ID: I, gm, gds, Av, measured };
      },
      describe(m) {
        return `Q-point V<sub>out</sub> = ${m.VQ.toFixed(3)} V, I<sub>D</sub> = ${(m.ID * 1e6).toFixed(1)} µA · g<sub>m</sub> = ${(m.gm * 1e3).toFixed(2)} mS · r<sub>o</sub> = ${m.gds > 0 ? (1e-3 / m.gds).toFixed(0) + " kΩ" : "∞"} · small-signal gain −g<sub>m</sub>(R<sub>D</sub>‖r<sub>o</sub>) = ${m.Av.toFixed(1)} · measured from the waveform ${m.measured.toFixed(1)}`;
      },
      note: [
        "The gate sits at a bias V_B plus a small sine. R_D turns the drain current into an output voltage, so a small swing at the gate becomes a large, inverted swing at the output, with gain −g_m(R_D ‖ r_o).",
        "Inside the transistor, the gate voltage moves the height of the source barrier. Near threshold, injection over the barrier depends exponentially on that height, which is where g_m comes from. The drain voltage pulls the barrier down slightly (drain-induced barrier lowering); that finite output resistance r_o is what limits the gain.",
        "On the output characteristics the operating point slides along the load line. Raise the amplitude and it runs into the linear region or cuts off, and the output clips. Make R_D·C_L comparable to the period and the gain falls while the output lags: that is the amplifier's bandwidth.",
      ],
      ref: "Hu, ch. 6 (MOSFET I–V, transconductance, output conductance) and ch. 7; Sze, ch. 6.",
    },
    ring: {
      name: "Ring oscillator", sel: "n0", free: true,
      params: [["VDD", "Supply V_DD", 0.4, 1.5, 0.01, 1, "V"], ["N", "Number of stages", 3, 9, 2, 5, "stages"], ["CL", "Load per stage C_L", 0.2, 5, 0.1, 1, "fF"], ["Wn", "NMOS width W_n", 40, 500, 10, 100, "nm"], ["Wp", "PMOS width W_p", 40, 800, 10, 200, "nm"]],
      nodes: (p) => Array.from({ length: p.N }, (_, k) => "v" + k),
      C: (p) => Array(p.N).fill(p.CL),
      init: (p) => Array.from({ length: p.N }, (_, k) => (k % 2 ? 0 : p.VDD)),
      ties: () => [],
      src: () => ({}),
      devs: (p) => {
        const a = [];
        for (let k = 0; k < p.N; k++) {
          const g = "v" + ((k - 1 + p.N) % p.N);
          const o = "v" + k;
          a.push({ id: "n" + k, t: "n", g, d: o, s: "0", W: "Wn", lab: `the stage ${k + 1} NMOS` }, { id: "p" + k, t: "p", g, d: o, s: "VDD", W: "Wp", lab: `the stage ${k + 1} PMOS` });
        }
        return a;
      },
      derive(d, p) {
        d.IDD = new Float64Array(NSAMP + 1);
        for (let k = 0; k < p.N; k++) for (let i = 0; i <= NSAMP; i++) d.IDD[i] += d["I_p" + k][i];
      },
      strips: (p) => [{ u: "V", s: Array.from({ length: p.N }, (_, k) => ["v" + k, "V_" + (k + 1)]) }, { u: "µA", s: [["IDD", "I_DD"]] }, { u: "µA", s: [["I_n0", "I_n1"], ["I_p0", "I_p1"], ["C_v0", "I_C1"]] }],
      texts: [],
      hint: "Each triangle is a CMOS inverter. Select its p or n chip to look inside that transistor. Dots are electrons charging and discharging each stage's load.",
      measure(d, p) {
        if (d.noOsc) return { oscillates: false };
        let e = 0;
        for (let i = 0; i < NSAMP; i++) e += (d.IDD[i] * d.P) / NSAMP;
        e *= p.VDD * 1e3;
        return { oscillates: true, period: d.P, freqGHz: 1000 / d.P, stageDelay: d.P / (2 * p.N), energy: e, NCV2: p.N * p.CL * p.VDD ** 2, powerUW: (e / d.P) * 1e3 };
      },
      describe(m) {
        if (!m.oscillates) return "The ring did not settle into oscillation at this supply voltage: the stages are too slow, or V<sub>DD</sub> is below the inverters' gain threshold.";
        return `Period ${m.period.toFixed(1)} ps, so f = ${m.freqGHz.toFixed(1)} GHz · stage delay t<sub>p</sub> = P/(2N) = ${m.stageDelay.toFixed(2)} ps · energy per cycle ${m.energy.toFixed(2)} fJ (N·C<sub>L</sub>V<sub>DD</sub>² = ${m.NCV2.toFixed(2)} fJ) · power ${m.powerUW.toFixed(0)} µW`;
      },
      note: [
        "An odd number of inverters in a loop has no stable state, so it oscillates with period 2N·t_p, where t_p is one stage's propagation delay. Foundries put ring oscillators on every wafer to measure gate delay.",
        "Each stage sees its input swing, its barriers collapse or rise, and its load charge through the PMOS or discharge through the NMOS. Select a stage's NMOS and play: its channel floods and empties once per period, out of step with its neighbours by 1/N of a cycle.",
        "Lower V_DD and the transistors approach threshold. The ballistic current falls exponentially with barrier height, so the frequency collapses while the energy per cycle falls as V_DD². That is the speed–power trade-off behind voltage scaling.",
      ],
      ref: "Hu, ch. 7 (CMOS inverter delay and power); Rabaey, Chandrakasan and Nikolić, Digital Integrated Circuits, ch. 5 (the CMOS inverter, ring oscillators).",
    },
    sram: {
      name: "6T SRAM cell", sel: "axL",
      params: [["VDD", "Supply V_DD", 0.5, 1.5, 0.01, 1, "V"], ["P", "Read–write cycle", 200, 2000, 10, 600, "ps"], ["Wpd", "Pull-down width W_PD", 40, 300, 5, 120, "nm"], ["Wax", "Access width W_AX", 40, 300, 5, 80, "nm"], ["Wpu", "Pull-up width W_PU", 40, 300, 5, 60, "nm"], ["CBL", "Bitline capacitance", 1, 20, 0.5, 5, "fF"], ["Cc", "Cell node capacitance", 0.1, 2, 0.05, 0.3, "fF"]],
      nodes: () => ["Q", "QB", "BL", "BLB"],
      C: (p) => [p.Cc, p.Cc, p.CBL, p.CBL],
      init: (p) => [0, p.VDD, p.VDD, p.VDD],
      // the cycle has four phases: read 0, write 1, read 1, write 0
      ph(t, p) {
        const L = p.P / 4;
        const x = ((t % p.P) + p.P) % p.P;
        const k = Math.min(3, Math.floor(x / L));
        return { L, k, u: x - k * L, r: 0.04 * L };
      },
      src(t, p) {
        const { L, k, u, r } = this.ph(t, p);
        const rd = k % 2 === 0;
        return {
          WL: p.VDD * (rd ? ramp(u, 0.35 * L, 0.9 * L, r) : ramp(u, 0.2 * L, 0.8 * L, r)),
          PRE: p.VDD * (rd ? clamp((0.3 * L - u) / r, 0, 1) : 0),
          WE: p.VDD * (rd ? 0 : ramp(u, 0.05 * L, 0.95 * L, r)),
        };
      },
      ties(t, p) {
        const s = this.src(t, p);
        const { k } = this.ph(t, p);
        const gp = (s.PRE / p.VDD) * 1e-3; // precharge conductance
        const gw = (s.WE / p.VDD) * 2e-3; // write driver conductance
        const w1 = k === 1;
        return [["BL", "VDD", gp], ["BLB", "VDD", gp], ["BL", w1 ? p.VDD : 0, gw], ["BLB", w1 ? 0 : p.VDD, gw]];
      },
      devs: () => [
        { id: "pdL", t: "n", g: "QB", d: "Q", s: "0", W: "Wpd", lab: "the left pull-down" },
        { id: "puL", t: "p", g: "QB", d: "Q", s: "VDD", W: "Wpu", lab: "the left pull-up" },
        { id: "pdR", t: "n", g: "Q", d: "QB", s: "0", W: "Wpd", lab: "the right pull-down" },
        { id: "puR", t: "p", g: "Q", d: "QB", s: "VDD", W: "Wpu", lab: "the right pull-up" },
        { id: "axL", t: "n", g: "WL", d: "BL", s: "Q", W: "Wax", lab: "the left access transistor" },
        { id: "axR", t: "n", g: "WL", d: "BLB", s: "QB", W: "Wax", lab: "the right access transistor" },
      ],
      strips: () => [{ u: "V", s: [["WL", "WL"], ["PRE", "precharge"], ["WE", "write drive"]] }, { u: "V", s: [["Q", "Q"], ["QB", "Q̄"]] }, { u: "V", s: [["BL", "BL"], ["BLB", "BL̄"]] }, { u: "µA", s: [["I_axL", "I_AX,L"], ["I_axR", "I_AX,R"]] }],
      texts: [["tQ", "Q", "V"], ["tQB", "QB", "V"], ["tBL", "BL", "V"], ["tBLB", "BLB", "V"], ["tIL", "I_axL", "I"], ["tIR", "I_axR", "I"]],
      hint: "Two cross-coupled inverters hold the bit on Q and Q̄; the access transistors join them to the bitlines while the wordline WL is high. The bitline precharge and write drivers are not drawn. Dots are electrons; select a p or n chip, or an access transistor, to look inside.",
      measure(d, p) {
        const L = p.P / 4;
        const at = (t) => Math.min(NSAMP, Math.round((t / p.P) * NSAMP));
        const mx = (a, t0, t1) => {
          let m = -9;
          for (let i = at(t0); i <= at(t1); i++) m = Math.max(m, a[i]);
          return m;
        };
        const held1 = d.Q[at(2 * L)] > p.VDD / 2;
        const disturb = Math.max(mx(d.Q, 0.35 * L, 0.9 * L), held1 ? mx(d.QB, 2.35 * L, 2.9 * L) : -9);
        const split0 = (d.BLB[at(0.9 * L)] - d.BL[at(0.9 * L)]) * 1e3;
        const split1 = (d.BL[at(2.9 * L)] - d.BLB[at(2.9 * L)]) * 1e3;
        const write1 = d.Q[at(2 * L)] > p.VDD / 2;
        const write0 = d.Q[NSAMP] < p.VDD / 2;
        // inverter trip point of the cell's own inverters, by nested bisection
        const tabN = model.tabN;
        const tabP = model.tabP;
        let a = 0;
        let b = p.VDD;
        for (let i = 0; i < 40; i++) {
          const m = (a + b) / 2;
          const f = (v) => p.Wpd * Il(tabN, m, v) - p.Wpu * Il(tabP, p.VDD - m, p.VDD - v);
          let lo = 0;
          let hi = p.VDD;
          for (let j = 0; j < 40; j++) {
            const v = (lo + hi) / 2;
            if (f(v) < 0) lo = v;
            else hi = v;
          }
          if ((lo + hi) / 2 > m) a = m;
          else b = m;
        }
        return { split0, split1, disturb, trip: (a + b) / 2, holds: disturb < (a + b) / 2, write1, write0, cellRatio: p.Wpd / p.Wax, pullUpRatio: p.Wpu / p.Wax };
      },
      describe(m) {
        return `Read: the bitlines split by ${m.split0.toFixed(0)} mV and ${m.split1.toFixed(0)} mV (a sense amplifier needs roughly 100 mV) · read disturb lifts the stored 0 to ${(m.disturb * 1e3).toFixed(0)} mV against an inverter trip point of ${(m.trip * 1e3).toFixed(0)} mV: ${m.holds ? "the cell holds" : "<b>the read flips the cell</b>"} · write 1 ${m.write1 ? "succeeds" : "<b>fails</b>"}, write 0 ${m.write0 ? "succeeds" : "<b>fails</b>"} · cell ratio W<sub>PD</sub>/W<sub>AX</sub> = ${m.cellRatio.toFixed(2)}, pull-up ratio W<sub>PU</sub>/W<sub>AX</sub> = ${m.pullUpRatio.toFixed(2)}`;
      },
      note: [
        "Six transistors: two cross-coupled inverters store a bit on Q and Q̄, and two access transistors connect them to the bitlines when the wordline rises. The cycle shown runs read 0, write 1, read 1, write 0, so it ends where it began.",
        "Read: both bitlines start precharged to V_DD. The side storing 0 pulls its bitline down through the access transistor and pull-down in series, and the 0 node rises a little: the read disturb. If it passed the inverter's trip point the read itself would flip the cell, so the access transistor is kept weaker than the pull-down. Shrink W_PD and widen W_AX to watch the disturb grow. In this ballistic model the pull-down conducts so well at low drain voltage that even extreme ratios only reach about 250 mV; real cells, whose low-voltage conductance is limited by scattering, need a cell ratio W_PD/W_AX of roughly 1.2 or more.",
        "Write: a driver forces one bitline to 0, and the access transistor must overpower the pull-up holding the 1 node. Raise W_PU to about five times W_AX and the write fails here; real cells keep the pull-up ratio below roughly 1.8, because their PMOS devices sit further from the ballistic limit. Select an access transistor and play: electrons leave the cell during reads and pour in during writes, and its source and drain swap roles as the bitline crosses the node voltage.",
      ],
      ref: "Hu, Modern Semiconductor Devices for ICs, memory devices (SRAM); Rabaey, Chandrakasan and Nikolić, Digital Integrated Circuits, ch. 12 (memory: SRAM read and write margins).",
    },
  };

  /** Default parameters of a circuit (the amplifier also centres its bias). */
  function defaults(cir) {
    const p = {};
    for (const q of cir.params) p[q[0]] = q[5];
    if (cir === CIRCUITS["cs-amp"]) centerBias(cir, p);
    return p;
  }

  /** Set the amplifier's gate bias so the DC output sits at V_DD/2. */
  function centerBias(cir, p) {
    let a = 0;
    let b = 1.6;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (dc1(cir, { in: m }, p) > p.VDD / 2) a = m;
      else b = m;
    }
    p.VB = +((a + b) / 2).toFixed(3);
  }

  /**
   * Transient simulation. A driven circuit runs two input periods and keeps
   * the second; a free-running one (the ring) runs until its period settles.
   * Returns d with NSAMP + 1 samples of every node, source, transistor
   * current (I_id), tie current (T#) and capacitor current (C_node), plus
   * d.P (period, ps), d.Imax and d.keys.
   */
  function simulate(cir, p) {
    const nodes = cir.nodes(p);
    const n = nodes.length;
    const idx = {};
    nodes.forEach((k, i) => (idx[k] = i));
    const devs = cir.devs(p);
    const Cs = cir.C(p);
    let X = Float64Array.from(cir.init(p));
    let t = 0;
    let P;
    let t0;
    const smp = nodes.map(() => new Float64Array(NSAMP + 1));
    const d = {};
    const go = (dt) => {
      t += dt;
      X = newton(X, Cs, dt, cir.src(t, p), cir.ties(t, p), devs, idx, p);
    };
    if (cir.free) {
      // time step from an estimate of one stage delay, C·V/(2I_on)
      const Ion = p.Wn * Il(model.tabN, p.VDD, p.VDD) || 1e-12;
      const tp = Math.min(5000, Math.max(0.05, (p.CL * 1e-3 * p.VDD) / (2 * Ion)));
      const dt = tp / 30;
      const hs = [0];
      const hv = [Float64Array.from(X)];
      const cr = []; // rising crossings of V_DD/2 at node 0
      for (let s = 0; s < 60000 && cr.length < 8; s++) {
        const v0 = X[0];
        go(dt);
        hs.push(t);
        hv.push(Float64Array.from(X));
        if (v0 < p.VDD / 2 && X[0] >= p.VDD / 2) cr.push(t - (dt * (X[0] - p.VDD / 2)) / (X[0] - v0));
      }
      if (cr.length >= 3) {
        t0 = cr[cr.length - 2];
        P = cr[cr.length - 1] - t0;
      } else {
        d.noOsc = true;
        P = t / 2;
        t0 = t / 2;
      }
      for (let k = 0; k <= NSAMP; k++) {
        const tt = t0 + (P * k) / NSAMP;
        const j = Math.min(hs.length - 2, Math.max(0, Math.floor(tt / dt)));
        const u = clamp((tt - hs[j]) / dt, 0, 1);
        for (let i = 0; i < n; i++) smp[i][k] = hv[j][i] * (1 - u) + hv[j + 1][i] * u;
      }
    } else {
      P = p.P;
      t0 = P;
      const sub = 8;
      const dt = P / (NSAMP * sub);
      for (let s = 1; s <= 2 * NSAMP * sub; s++) {
        go(dt);
        const q = s - NSAMP * sub;
        if (q >= 0 && q % sub === 0) for (let i = 0; i < n; i++) smp[i][q / sub] = X[i];
      }
    }
    nodes.forEach((k, i) => (d[k] = smp[i]));
    const sk = Object.keys(cir.src(0, p));
    sk.forEach((k) => (d[k] = new Float64Array(NSAMP + 1)));
    devs.forEach((dv) => (d["I_" + dv.id] = new Float64Array(NSAMP + 1)));
    const nt = cir.ties(0, p).length;
    for (let j = 0; j < nt; j++) d["T" + j] = new Float64Array(NSAMP + 1);
    for (let k = 0; k <= NSAMP; k++) {
      const tt = t0 + (P * k) / NSAMP;
      const s = cir.src(tt, p);
      const val = (q) => (idx[q] !== undefined ? smp[idx[q]][k] : q === "0" ? 0 : q === "VDD" ? p.VDD : s[q]);
      sk.forEach((q) => (d[q][k] = s[q]));
      devs.forEach((dv) => (d["I_" + dv.id][k] = fetI(dv, val(dv.g), val(dv.d), val(dv.s), p)));
      cir.ties(tt, p).forEach(([nd, tg, G], j) => (d["T" + j][k] = G * ((typeof tg === "number" ? tg : val(tg)) - val(nd))));
    }
    // capacitor currents by central differences around the periodic waveform
    const h = P / NSAMP;
    nodes.forEach((q, i) => {
      const a = smp[i];
      const o = new Float64Array(NSAMP + 1);
      for (let k = 0; k <= NSAMP; k++) {
        const km = k === 0 ? NSAMP - 1 : k - 1;
        const kp = k === NSAMP ? 1 : k + 1;
        o[k] = (Cs[i] * 1e-3 * (a[kp] - a[km])) / (2 * h);
      }
      d["C_" + q] = o;
    });
    if (cir.derive) cir.derive(d, p);
    d.P = P;
    d.devs = devs;
    d.keys = Object.keys(d).filter((k) => d[k] instanceof Float64Array);
    let im = 1e-12;
    for (const k of d.keys) if (/^(I_|C_|T\d|IDD)/.test(k)) for (const v of d[k]) im = Math.max(im, Math.abs(v));
    d.Imax = im;
    return d;
  }

  /** All waveforms at circuit time tt (ps), interpolated. */
  function sample(d, tt) {
    const P = d.P;
    const x = ((((tt % P) + P) % P) / P) * NSAMP;
    const i = Math.min(x | 0, NSAMP - 1);
    const u = x - i;
    const o = {};
    for (const k of d.keys) o[k] = d[k][i] * (1 - u) + d[k][i + 1] * u;
    return o;
  }
  function sampleAt(d, i) {
    const o = {};
    for (const k of d.keys) o[k] = d[k][i];
    return o;
  }

  /** A transistor's own bias from a sample: V_GS/V_SG, |V_DS| and |I|, and whether source and drain have swapped. */
  function biasOf(s, dv, VDD) {
    const v = (k) => (k === "0" ? 0 : k === "VDD" ? VDD : s[k]);
    const g = v(dv.g);
    const d = v(dv.d);
    const so = v(dv.s);
    const I = Math.abs(s["I_" + dv.id]);
    if (dv.t === "n") {
      const lo = Math.min(d, so);
      return { VG: g - lo, VD: Math.abs(d - so), I, sw: d < so };
    }
    const hi = Math.max(d, so);
    return { VG: hi - g, VD: Math.abs(d - so), I, sw: d > so };
  }

  // -------------------------------------------------------------- quantum view of one transistor
  /**
   * Incoherent sum over 2K continuous sources: K energies from each contact,
   * spread over the occupied states and weighted by the Fermi factor. Each
   * runs its own wavefunction on the same grid and potential.
   */
  class ChannelView {
    constructor() {
      this.grid = new EI.Grid({ Lx: CX.Lx, Ly: CX.Ly, Nx: CX.Nx, Ny: CX.Ny, dt: 0.15, gam: 2, absorb: [4, 4, 0, 3] });
      this.N = this.grid.N;
      this.rho = new Float64Array(this.N);
      this.mat = new Uint8Array(this.N);
      this.psi = [];
      this.src = [];
      this.K = 3; // energies per contact
      this.t = 0;
      this.settle = 0; // solver time of the last bias change
      this.vg = -9;
      this.vd = -9;
    }

    setDevice(dv) {
      this.dev = dv;
      this.p = dv.t === "p";
      this.m = this.p ? 0.49 : 0.26;
      this.grid.setMass(this.m);
      const { Nx, Ny, dx, dy } = this.grid;
      for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) this.mat[j * Nx + i] = cMat((i + 0.5) * dx, (j + 0.5) * dy, this.p);
      this.psi = [];
      this.vg = -9;
    }

    setEnergies(K) {
      this.K = K;
      this.psi = [];
      if (this.vg > -9) this.setBias(this.vg, this.vd, true);
    }

    /** Apply a bias; changes under 2 mV are ignored unless forced. */
    setBias(VG, VD, force) {
      if (!force && Math.abs(VG - this.vg) < 0.002 && Math.abs(VD - this.vd) < 0.002) return false;
      this.vg = VG;
      this.vd = VD;
      const { Nx, Ny, dx, dy, V } = this.grid;
      for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) V[j * Nx + i] = cPot((i + 0.5) * dx, (j + 0.5) * dy, VG, VD);
      this.grid.setPotential(V);
      this.buildSources();
      this.settle = this.t;
      return true;
    }

    buildSources() {
      const K = this.K;
      const EF = efOf(this.m);
      const lo = 0.02;
      const hi = Math.max(EF + 5 * model.kT, 0.03);
      const dE = (hi - lo) / K;
      const m = this.m;
      const { Nx, Ny, dx, dy, N } = this.grid;
      const sT = CX.wb / 2.355;
      this.src = [];
      if (this.psi.length !== 2 * K) this.psi = Array.from({ length: 2 * K }, () => ({ re: new Float64Array(N), im: new Float64Array(N) }));
      for (let c = 0; c < 2; c++) {
        for (let k = 0; k < K; k++) {
          const e = lo + (k + 0.5) * dE;
          const w = fermi(e - EF) * dE;
          const kk = Math.sqrt((e * m) / C);
          const sL = Math.min((1.2 * 2 * Math.PI) / kk, 4);
          const x0 = c ? CX.Lx - 7 : 7;
          const dir = c ? -1 : 1;
          const idx = [];
          const sr = [];
          const si = [];
          for (let j = 0; j < Ny; j++) {
            const y = (j + 0.5) * dy;
            const gy = Math.exp(-((y - CX.yb) ** 2) / (2 * sT * sT));
            if (gy < 1e-3) continue;
            for (let i = 0; i < Nx; i++) {
              const u = ((i + 0.5) * dx - x0) * dir;
              const g = gy * Math.exp((-u * u) / (2 * sL * sL));
              if (g < 1e-3) continue;
              idx.push(j * Nx + i);
              sr.push(g * Math.cos(kk * u));
              si.push(g * Math.sin(kk * u));
            }
          }
          // the drain's states sit V_DS lower in energy
          this.src.push({ w, E: c ? e - this.vd : e, idx: Int32Array.from(idx), sr: Float64Array.from(sr), si: Float64Array.from(si) });
        }
      }
      this.wsum = this.src.reduce((a, s) => a + s.w, 0) || 1;
    }

    step() {
      const dt = this.grid.dt;
      this.psi.forEach((ps, n) => {
        this.grid.step(ps.re, ps.im);
        EI.inject(ps.re, ps.im, this.src[n], this.t, 0.02 * dt);
      });
      this.t += dt;
    }

    /** Fermi-weighted density Σ w|ψ|² into this.rho. */
    density() {
      const { N, rho, psi, src } = this;
      rho.fill(0);
      psi.forEach((ps, n) => {
        const w = src[n].w / this.wsum;
        const re = ps.re;
        const im = ps.im;
        for (let q = 0; q < N; q++) rho[q] += w * (re[q] * re[q] + im[q] * im[q]);
      });
      return rho;
    }

    /** Fermi-weighted probability current at cell q: Σ w Im(ψ*∇ψ), by central differences. */
    current(q) {
      const { psi, src } = this;
      const { Nx, dx, dy } = this.grid;
      let jx = 0;
      let jy = 0;
      for (let n = 0; n < psi.length; n++) {
        const w = src[n].w / this.wsum;
        const re = psi[n].re;
        const im = psi[n].im;
        jx += (w * (re[q] * (im[q + 1] - im[q - 1]) - im[q] * (re[q + 1] - re[q - 1]))) / (2 * dx);
        jy += (w * (re[q] * (im[q + Nx] - im[q - Nx]) - im[q] * (re[q + Nx] - re[q - Nx]))) / (2 * dy);
      }
      return [jx, jy];
    }
  }

  Object.assign(EI, {
    CX, model, setTemperature, fermi, efOf, phiB, cPot, cMat, subband, devI, TBN, TBS, makeTable, buildTables, buildTablesAsync, Il,
    fetI, resid, solveLin, newton, dc1, NSAMP, cross, CIRCUITS, defaults, centerBias, simulate, sample, sampleAt, biasOf, ChannelView,
  });
})((globalThis.EI = globalThis.EI || {}));
