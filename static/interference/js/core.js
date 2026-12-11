/* Electron Interference Explorer: numerical core.
 *
 * Units throughout: lengths in nm, energies in eV, times in fs.
 *
 * This file has no knowledge of the page. It holds the physical constants,
 * the 2D FFT, the split-operator Schrödinger solver and the 1D
 * tight-binding transmission, so the tests can run it under Node as is.
 */
"use strict";
(function (EI) {
  // ---------------------------------------------------------------- constants
  const C = 0.0380998; // ħ²/2m₀ in eV·nm²
  const HB = 0.658212; // ħ in eV·fs
  const VOX = 3.1; // Si/SiO₂ conduction-band offset in eV
  const KB = 8.617e-5; // Boltzmann constant in eV/K
  const G0 = 7.748e-5; // conductance quantum 2q²/h in S

  // smooth step of width w centred on 0, and a smooth box from a to b
  const sig = (x, w) => 0.5 * (1 + Math.tanh(x / w));
  const box = (x, a, b, w) => sig(x - a, w) - sig(x - b, w);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------------------------------------------------------------- FFT
  // Radix-2 decimation-in-time. Both passes below compute exactly the same
  // butterflies in the same order; they differ only in memory layout.

  function bitReversal(n) {
    const rev = new Uint32Array(n);
    const bits = Math.round(Math.log2(n));
    for (let i = 0; i < n; i++) {
      let r = 0;
      let x = i;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      rev[i] = r;
    }
    return rev;
  }

  function twiddles(n) {
    const cs = new Float64Array(n / 2);
    const sn = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cs[i] = Math.cos((2 * Math.PI * i) / n);
      sn[i] = Math.sin((2 * Math.PI * i) / n);
    }
    return { cs, sn };
  }

  /** In-place FFT of n contiguous complex values starting at offset o.
   *  Unnormalised; inv selects the sign of the exponent. */
  function fft1(n) {
    const rev = bitReversal(n);
    const { cs, sn } = twiddles(n);
    return (re, im, o, inv) => {
      for (let i = 0; i < n; i++) {
        const j = rev[i];
        if (j > i) {
          let t = re[o + i];
          re[o + i] = re[o + j];
          re[o + j] = t;
          t = im[o + i];
          im[o + i] = im[o + j];
          im[o + j] = t;
        }
      }
      const sg = inv ? 1 : -1;
      for (let size = 2; size <= n; size <<= 1) {
        const h = size >> 1;
        const st = n / size;
        for (let i = 0; i < n; i += size) {
          for (let j = 0, k = 0; j < h; j++, k += st) {
            const a = o + i + j;
            const b = a + h;
            const wr = cs[k];
            const wi = sg * sn[k];
            const br = re[b];
            const bi = im[b];
            const xr = br * wr - bi * wi;
            const xi = br * wi + bi * wr;
            re[b] = re[a] - xr;
            im[b] = im[a] - xi;
            re[a] += xr;
            im[a] += xi;
          }
        }
      }
    };
  }

  /** FFT down every column of an Nx × Ny row-major array at once.
   *  Each butterfly is applied to a whole row pair, so the inner loop runs
   *  over contiguous memory. That is about 1.6× faster than copying each
   *  column out and back, and gives bit-identical results. */
  function fftColumns(Nx, Ny) {
    const rev = bitReversal(Ny);
    const { cs, sn } = twiddles(Ny);
    return (re, im, inv) => {
      for (let j = 0; j < Ny; j++) {
        const r = rev[j];
        if (r > j) {
          const a = j * Nx;
          const b = r * Nx;
          for (let i = 0; i < Nx; i++) {
            let t = re[a + i];
            re[a + i] = re[b + i];
            re[b + i] = t;
            t = im[a + i];
            im[a + i] = im[b + i];
            im[b + i] = t;
          }
        }
      }
      const sg = inv ? 1 : -1;
      for (let size = 2; size <= Ny; size <<= 1) {
        const h = size >> 1;
        const st = Ny / size;
        for (let g = 0; g < Ny; g += size) {
          for (let j = 0, k = 0; j < h; j++, k += st) {
            const wr = cs[k];
            const wi = sg * sn[k];
            const a0 = (g + j) * Nx;
            const b0 = a0 + h * Nx;
            for (let i = 0; i < Nx; i++) {
              const a = a0 + i;
              const b = b0 + i;
              const br = re[b];
              const bi = im[b];
              const xr = br * wr - bi * wi;
              const xi = br * wi + bi * wr;
              re[b] = re[a] - xr;
              im[b] = im[a] - xi;
              re[a] += xr;
              im[a] += xi;
            }
          }
        }
      }
    };
  }

  /** 2D FFT on a row-major Nx × Ny grid: rows first, then columns. */
  function fft2(Nx, Ny) {
    const row = fft1(Nx);
    const col = fftColumns(Nx, Ny);
    const run = (re, im, inv) => {
      for (let j = 0; j < Ny; j++) row(re, im, j * Nx, inv);
      col(re, im, inv);
    };
    return {
      forward: (re, im) => run(re, im, false),
      inverse: (re, im) => run(re, im, true),
    };
  }

  // ---------------------------------------------------------------- solver
  /**
   * Split-operator (Strang) solution of iħ∂ψ/∂t = [−ħ²∇²/2m* + V]ψ on a
   * periodic Lx × Ly box sampled at the cell centres of an Nx × Ny grid:
   *
   *   ψ ← e^{−iVΔt/2ħ} · F⁻¹ e^{−iħk²Δt/2m*} F · e^{−iVΔt/2ħ} ψ
   *
   * Edges are made absorbing by multiplying ψ, after each potential
   * half-step, by exp(−γ s² Δt/2), where s rises from 0 to 1 across a strip
   * of the given width on each side. The probability removed is booked to
   * that side, which gives the "where the electron went" fractions.
   */
  class Grid {
    /**
     * @param {object} o
     * @param {number} o.Lx, o.Ly  domain size in nm
     * @param {number} o.Nx, o.Ny  grid size, powers of 2
     * @param {number} o.dt        time step in fs
     * @param {number} o.gam       absorber strength γ in 1/fs
     * @param {number[]} o.absorb  absorber widths [left, right, top, bottom] in nm; 0 for none
     */
    constructor(o) {
      Object.assign(this, { Lx: o.Lx, Ly: o.Ly, Nx: o.Nx, Ny: o.Ny, dt: o.dt, gam: o.gam });
      this.dx = o.Lx / o.Nx;
      this.dy = o.Ly / o.Ny;
      const N = (this.N = o.Nx * o.Ny);
      this.V = new Float64Array(N);
      this.cv = new Float64Array(N); // cos and sin of the potential half-step phase
      this.sv = new Float64Array(N);
      this.eTr = new Float64Array(N); // kinetic propagator in k-space, with the 1/N of the inverse FFT
      this.eTi = new Float64Array(N);
      this.fft = fft2(o.Nx, o.Ny);
      this.buildAbsorber(o.absorb);
    }

    buildAbsorber(w) {
      const { Nx, Ny, dx, dy, Lx, Ly } = this;
      const idx = [];
      const mask = [];
      const side = [];
      for (let j = 0; j < Ny; j++) {
        for (let i = 0; i < Nx; i++) {
          const x = (i + 0.5) * dx;
          const y = (j + 0.5) * dy;
          const d = [x, Lx - x, y, Ly - y];
          let s = 0;
          let sd = 0;
          for (let q = 0; q < 4; q++) {
            if (!w[q]) continue;
            const u = 1 - d[q] / w[q];
            if (u > s) {
              s = u;
              sd = q;
            }
          }
          if (s > 0) {
            idx.push(j * Nx + i);
            mask.push(Math.exp((-this.gam * s * s * this.dt) / 2));
            side.push(sd);
          }
        }
      }
      this.bi = Int32Array.from(idx);
      this.bm = Float64Array.from(mask);
      this.bs = Uint8Array.from(side);
    }

    /** Set the potential V (eV) and precompute the half-step phase. */
    setPotential(V) {
      if (V !== this.V) this.V.set(V);
      const h = this.dt / (2 * HB);
      for (let k = 0; k < this.N; k++) {
        this.cv[k] = Math.cos(this.V[k] * h);
        this.sv[k] = Math.sin(this.V[k] * h);
      }
    }

    /** Set the effective mass (in m₀) and precompute the kinetic step. */
    setMass(m) {
      const { Nx, Ny, Lx, Ly, dt, N } = this;
      for (let j = 0; j < Ny; j++) {
        const ky = ((2 * Math.PI) / Ly) * (j < Ny / 2 ? j : j - Ny);
        for (let i = 0; i < Nx; i++) {
          const kx = ((2 * Math.PI) / Lx) * (i < Nx / 2 ? i : i - Nx);
          const ph = (((C / m) * (kx * kx + ky * ky)) * dt) / HB;
          this.eTr[j * Nx + i] = Math.cos(ph) / N;
          this.eTi[j * Nx + i] = -Math.sin(ph) / N;
        }
      }
    }

    /** Potential half-step and absorber. Adds absorbed probability to lost[side] if given. */
    halfV(re, im, lost) {
      const { cv: c, sv: s, bi, bm, bs, N } = this;
      for (let q = 0; q < N; q++) {
        const r = re[q];
        const m = im[q];
        re[q] = r * c[q] + m * s[q];
        im[q] = m * c[q] - r * s[q];
      }
      if (lost) {
        for (let n = 0; n < bi.length; n++) {
          const q = bi[n];
          const f = bm[n];
          const p = re[q] * re[q] + im[q] * im[q];
          lost[bs[n]] += p * (1 - f * f);
          re[q] *= f;
          im[q] *= f;
        }
      } else {
        for (let n = 0; n < bi.length; n++) {
          const q = bi[n];
          re[q] *= bm[n];
          im[q] *= bm[n];
        }
      }
    }

    /** One full time step of ψ = re + i·im. */
    step(re, im, lost) {
      const { eTr, eTi, N } = this;
      this.halfV(re, im, lost);
      this.fft.forward(re, im);
      for (let q = 0; q < N; q++) {
        const r = re[q];
        const m = im[q];
        re[q] = r * eTr[q] - m * eTi[q];
        im[q] = r * eTi[q] + m * eTr[q];
      }
      this.fft.inverse(re, im);
      this.halfV(re, im, lost);
    }
  }

  /** A monochromatic source term: adds a·g(r)·e^{−iEt/ħ} to ψ each step,
   *  where g is a precomputed complex profile on the cells in idx. */
  function inject(re, im, src, t, a) {
    const w = (src.E / HB) * t;
    const c = Math.cos(w);
    const s = Math.sin(w);
    const { idx, sr, si } = src;
    for (let n = 0; n < idx.length; n++) {
      const q = idx[n];
      const r = sr[n];
      const m = si[n];
      re[q] += a * (r * c + m * s);
      im[q] += a * (m * c - r * s);
    }
  }

  // ---------------------------------------------------------------- 1D transmission
  // Nearest-neighbour tight binding along a line of sites with on-site
  // energies Vc and hopping t₀ = ħ²/(2m*Δx²), attached at both ends to
  // semi-infinite uniform leads. With the lead self-energies Σ = −t₀e^{ika}
  // on the end sites, T(E) = Γ_L Γ_R |G₁ₙ|², where Γ = 2t₀ sin(ka).
  // (E − H − Σ)g = e_last is solved by the Thomas algorithm, so g₁ = G₁ₙ.

  const scratch = { n: 0 };
  function work(n) {
    if (scratch.n < n) {
      scratch.n = Math.max(n, 512);
      for (const k of ["cr", "ci", "dr", "di"]) scratch[k] = new Float64Array(scratch.n);
    }
    return scratch;
  }

  /** Transmission probability at energy E through the profile Vc (eV) with hopping t0 (eV). */
  function T1(E, Vc, t0) {
    const Nx = Vc.length;
    const cL = 1 - (E - Vc[0]) / (2 * t0);
    const cR = 1 - (E - Vc[Nx - 1]) / (2 * t0);
    if (Math.abs(cL) >= 1 || Math.abs(cR) >= 1) return 0; // outside a lead's band
    const sL = Math.sqrt(1 - cL * cL);
    const sR = Math.sqrt(1 - cR * cR);
    const { cr, ci, dr, di } = work(Nx);
    let pr = 0;
    let pi = 0;
    let qr = 0;
    let qi = 0;
    for (let i = 0; i < Nx; i++) {
      let br = E - Vc[i] - 2 * t0;
      let bi = 0;
      if (i === 0) {
        br += t0 * cL;
        bi += t0 * sL;
      }
      if (i === Nx - 1) {
        br += t0 * cR;
        bi += t0 * sR;
      }
      br -= t0 * pr;
      bi -= t0 * pi;
      const den = br * br + bi * bi;
      cr[i] = (t0 * br) / den;
      ci[i] = (-t0 * bi) / den;
      const nr = (i === Nx - 1 ? 1 : 0) - t0 * qr;
      const ni = -t0 * qi;
      dr[i] = (nr * br + ni * bi) / den;
      di[i] = (ni * br - nr * bi) / den;
      pr = cr[i];
      pi = ci[i];
      qr = dr[i];
      qi = di[i];
    }
    let xr = dr[Nx - 1];
    let xi = di[Nx - 1];
    for (let i = Nx - 2; i >= 0; i--) {
      const ar = dr[i] - (cr[i] * xr - ci[i] * xi);
      const ai = di[i] - (cr[i] * xi + ci[i] * xr);
      xr = ar;
      xi = ai;
    }
    const T = 4 * t0 * t0 * sL * sR * (xr * xr + xi * xi);
    return isFinite(T) ? Math.min(T, 1) : 0;
  }

  /** T(E) on n points up to Emax, with narrow resonances refined.
   *  Returns { curve: [[E, T], …], peaks: [[E_peak, T_peak, T_coarse], …] }. */
  function transmissionCurve(Vc, t0, Emax, n = 320) {
    const dE = Emax / n;
    const curve = [];
    for (let e = 1; e <= n; e++) {
      const E = dE * e;
      curve.push([E, T1(E, Vc, t0)]);
    }
    // a resonance narrower than dE is straddled by the coarse scan; search around each local maximum
    const peaks = [];
    for (let i = 1; i < n - 1; i++) {
      const T = curve[i][1];
      if (T > curve[i - 1][1] && T >= curve[i + 1][1] && T > 0.01 && T < 0.999) {
        let bE = curve[i][0];
        let bT = T;
        for (let q = 0; q <= 200; q++) {
          const E = curve[i][0] - dE + (2 * dE * q) / 200;
          const t = T1(E, Vc, t0);
          if (t > bT) {
            bT = t;
            bE = E;
          }
        }
        if (bT > 0.5) {
          peaks.push([bE, bT, T]);
          curve[i] = [bE, bT];
        }
      }
    }
    return { curve, peaks };
  }

  Object.assign(EI, { C, HB, VOX, KB, G0, sig, box, clamp, fft1, fftColumns, fft2, Grid, inject, T1, transmissionCurve });
})((globalThis.EI = globalThis.EI || {}));
