/* Electron Interference Explorer: device catalogue and single-device simulation.
 *
 * Each device is an analytic conduction-band profile V(x, y) on a 2D
 * cross-section, drawn after the figures in
 *   C. Hu, Modern Semiconductor Devices for Integrated Circuits (Hu), and
 *   S. M. Sze and K. K. Ng, Physics of Semiconductor Devices (Sze).
 * These are textbook band-edge shapes, not self-consistent Poisson solutions.
 *
 * A device entry:
 *   id, name          route (#id) and button text
 *   Lx, Ly, Nx, Ny    domain in nm and grid size (powers of 2)
 *   mode, E, ang, w   default source: "packet" or "beam", energy (eV), angle (°), width (nm FWHM)
 *   x0, y0            source centre (nm); y0 is also where the cut line starts
 *   sL                packet length along the direction of travel (nm)
 *   Emax              top of the energy slider and T(E) axis (eV)
 *   params            [key, label, min, max, step, default, unit]
 *   sides             names for the left, right, top and bottom absorbing edges
 *   pot(x, y, p)      returns [V in eV, material id]
 *   labels(p)         [x, y, text] overlay labels (text may contain HTML)
 *   extra(p, m, E, θ) one line of derived numbers
 *   note, ref         the explanation under the figure and its sources
 *   optional: res (start at the first resonance), mass (fixed m*), atom (atomistic lattice view)
 */
"use strict";
(function (EI) {
  const { C, VOX, sig, box, clamp } = EI;

  // material ids: 0 Si, 1 oxide, 2 gate, 3 metal, 4 n+ Si, 5 p Si, 6 AlGaAs
  const DEVICES = [
    {
      id: "nanosheet", name: "GAA nanosheets",
      Lx: 100, Ly: 52, Nx: 256, Ny: 128, mode: "beam", E: 0.2, x0: 16, y0: 26, w: 40, ang: 0, sL: 8, Emax: 0.8,
      params: [["VG", "Gate voltage V_G", 0, 1, 0.01, 0.6, "V"], ["t", "Sheet thickness", 3, 8, 0.5, 5, "nm"], ["pitch", "Sheet pitch", 6, 14, 0.5, 10, "nm"]],
      sides: ["Back to source", "Into the drain", "Out the sides", "Out the sides"],
      pot(x, y, p) {
        const ch = x > 42 && x < 58;
        const phi = clamp(0.25 - 0.4 * p.VG, -0.2, 0.6);
        const cs = [26 - p.pitch, 26, 26 + p.pitch];
        let inS = 0;
        let near = 99;
        for (const c of cs) {
          inS = Math.max(inS, box(y, c - p.t / 2, c + p.t / 2, 0.25));
          near = Math.min(near, Math.abs(y - c) - p.t / 2);
        }
        const sd = box(y, 6, 46, 0.3) * (1 - box(x, 42, 58, 0.4));
        const bd = box(x, 42, 58, 0.4) * inS;
        const si = clamp(sd + bd, 0, 1);
        const V = VOX * (1 - si) + si * phi * box(x, 42, 58, 1.5);
        const m = si > 0.5 ? (ch ? 0 : 4) : ch && near > 1 && y > cs[0] - p.t / 2 - 4 && y < cs[2] + p.t / 2 + 4 ? 2 : 1;
        return [V, m];
      },
      labels: (p) => [[22, 10, "Source n<sup>+</sup>"], [78, 10, "Drain n<sup>+</sup>"], [50, 26 - p.pitch / 2, "gate"], [50, 26 + p.pitch / 2, "gate"], [50, 4, "spacer / oxide"]],
      extra: (p, m) => `Sheet subband E₁ ≈ ${((1000 * C) / m * (Math.PI / p.t) ** 2).toFixed(0)} meV above the channel band edge`,
      note: [
        "Three stacked nanosheets act as three coherent slits. Where the beams overlap in the drain, paths that differ by a whole wavelength add into bright fringes and paths that differ by half a wavelength cancel.",
        "Raise the energy and the fringes crowd together, since the fringe angle follows sin θ ≈ nλ/pitch. Thin the sheets and the subband energy rises, so less of the beam gets through. Lowering V_G raises the channel barrier and closes the slits.",
      ],
      ref: "Hu, Modern Semiconductor Devices for ICs, ch. 7 (multigate MOSFETs and scaling); Sze, Physics of Semiconductor Devices, ch. 6 (MOSFETs).",
    },
    {
      id: "finfet", name: "FinFET / double gate",
      Lx: 100, Ly: 44, Nx: 256, Ny: 128, mode: "beam", E: 0.15, x0: 16, y0: 22, w: 24, ang: 0, sL: 8, Emax: 0.8,
      params: [["VG", "Gate voltage V_G", 0, 1, 0.01, 0.6, "V"], ["t", "Fin (body) thickness", 3, 14, 0.5, 7, "nm"]],
      sides: ["Back to source", "Into the drain", "Out the sides", "Out the sides"],
      pot(x, y, p) {
        const phi = clamp(0.35 - 0.45 * p.VG, -0.2, 0.6);
        const ch = x > 40 && x < 60;
        const sd = box(y, 6, 38, 0.3) * (1 - box(x, 40, 60, 0.4));
        const bd = box(x, 40, 60, 0.4) * box(y, 22 - p.t / 2, 22 + p.t / 2, 0.25);
        const si = clamp(sd + bd, 0, 1);
        const V = VOX * (1 - si) + si * phi * box(x, 40, 60, 1.5);
        const m = si > 0.5 ? (ch ? 0 : 4) : ch && Math.abs(y - 22) > p.t / 2 + 1 && y > 3 && y < 41 ? 2 : 1;
        return [V, m];
      },
      labels: (p) => [[22, 10, "Source"], [78, 10, "Drain"], [50, (22 - p.t / 2) / 2 + 1.5, "gate"], [50, (22 + p.t / 2 + 44) / 2 - 1.5, "gate"]],
      extra: (p, m) => `Fin subband E₁ ≈ ${((1000 * C) / m * (Math.PI / p.t) ** 2).toFixed(0)} meV, E₂ ≈ ${((4000 * C) / m * (Math.PI / p.t) ** 2).toFixed(0)} meV`,
      note: [
        "A top-down cut through the fin. Gates on both sides squeeze the body into a waveguide: only transverse modes with E_n = n²ħ²π²/(2m*t²) below the electron's energy can pass.",
        "A thin fin admits a single mode, so the drain shows a clean single-slit diffraction fan with dark minima where sin θ ≈ nλ/t. Widen the fin past the second mode and the two modes beat, so the cloud zig-zags inside the channel. That beating is interference between modes.",
      ],
      ref: "Hu, ch. 7 (FinFET and ultra-thin-body SOI); Sze, ch. 6.",
    },
    {
      id: "mosfet", name: "Planar MOSFET",
      Lx: 100, Ly: 44, Nx: 256, Ny: 128, mode: "packet", E: 0.22, x0: 18, y0: 12, w: 8, ang: 0, sL: 6, Emax: 0.8,
      params: [["VG", "Gate voltage V_G", 0, 1, 0.01, 0.55, "V"], ["VD", "Drain voltage V_DS", 0, 0.6, 0.01, 0.2, "V"]],
      sides: ["Back to source", "Into the drain", "Into the gate stack", "Into the substrate"],
      pot(x, y, p) {
        const phi = clamp(0.5 - 0.6 * p.VG - 0.1 * p.VD, -0.2, 0.7);
        const gx = box(x, 40, 60, 1.5);
        const Vsi = phi * gx - p.VD * sig(x - 60, 1.5) + Math.max(0.3 * (1 - Math.exp(-Math.max(y - 8, 0) / 5)) * gx, 0.5 * sig(y - 24, 1.5));
        const s = sig(y - 8, 0.15);
        const V = (x > 40 && x < 60 && y < 7 ? 4 : VOX) * (1 - s) + Vsi * s;
        const m = y < 7 && x > 40 && x < 60 ? 2 : y < 8 ? 1 : (x < 40 || x > 60) && y < 24 ? 4 : 5;
        return [V, m];
      },
      labels: () => [[20, 4, "oxide / spacer"], [50, 3.5, "gate"], [20, 18, "Source n<sup>+</sup>"], [80, 18, "Drain n<sup>+</sup>"], [50, 34, "p-body"]],
      extra: (p) => `Source–channel barrier ≈ ${(1000 * clamp(0.5 - 0.6 * p.VG - 0.1 * p.VD, -0.2, 0.7)).toFixed(0)} meV (lowered by V_DS through DIBL)`,
      note: [
        "The gate sets the source-to-channel barrier, and V_DS pulls it down a little more (drain-induced barrier lowering). Under the gate the band bends down at the Si/SiO₂ interface, so the cloud in the channel hugs the surface as an inversion layer.",
        "Part of the packet reflects at the source and drain junctions. The returning waves cross the incoming ones and leave fringes along the channel, a Fabry–Pérot effect that only matters at these sub-20 nm gate lengths. Switch to Time-averaged to see the standing pattern.",
      ],
      ref: "Hu, ch. 5 (MOS capacitor), ch. 6–7 (MOSFET, DIBL); Sze, ch. 4 and 6.",
    },
    {
      id: "pn", name: "pn junction",
      Lx: 100, Ly: 40, Nx: 256, Ny: 128, mode: "packet", E: 0.3, x0: 22, y0: 20, w: 30, ang: 0, sL: 7, Emax: 1.2,
      params: [["Va", "Applied bias V_a (forward +)", -0.5, 0.8, 0.01, 0.45, "V"], ["W", "Depletion width", 4, 40, 1, 14, "nm"]],
      sides: ["Back into n side", "Into p side", "Out the sides", "Out the sides"],
      pot(x, y, p) {
        // parabolic depletion profile, height V_bi − V_a with V_bi = 0.85 V
        const h = Math.max(0.85 - p.Va, 0);
        const a = 50 - p.W / 2;
        const b = 50 + p.W / 2;
        let f;
        if (x < a) f = 0;
        else if (x < 50) f = 0.5 * ((x - a) / (p.W / 2)) ** 2;
        else if (x < b) f = 1 - 0.5 * ((b - x) / (p.W / 2)) ** 2;
        else f = 1;
        return [h * f, x < 50 ? 4 : 5];
      },
      labels: () => [[20, 6, "n side"], [82, 6, "p side"], [50, 35, "depletion"]],
      extra: (p) => `Barrier V_bi − V_a = ${(1000 * Math.max(0.85 - p.Va, 0)).toFixed(0)} meV (V_bi = 0.85 V)`,
      note: [
        "Electrons from the n side meet the built-in barrier. Below its top they reflect, and the incident and reflected waves form standing fringes spaced λ/2 on the n side. Time-averaged view shows them most clearly.",
        "Above the top, a smooth depletion ramp transmits almost everything. Reflection needs the potential to change within about one wavelength. Shrink the depletion width (heavier doping) and you get partial reflection even above the barrier, and tunneling below it.",
      ],
      ref: "Hu, ch. 4 (PN junctions); Sze, ch. 2.",
    },
    {
      id: "rtd", name: "Resonant tunneling",
      Lx: 100, Ly: 40, Nx: 256, Ny: 128, mode: "packet", E: 0.1, x0: 20, y0: 20, w: 30, ang: 0, sL: 12, Emax: 1, res: true,
      params: [["Vb", "Barrier height", 0.2, 1.2, 0.01, 0.6, "eV"], ["bw", "Barrier thickness", 0.8, 3, 0.1, 1.5, "nm"], ["ww", "Well width", 3, 10, 0.1, 5, "nm"], ["VD", "Bias across structure", 0, 0.4, 0.01, 0, "V"]],
      sides: ["Reflected (emitter)", "Transmitted (collector)", "Out the sides", "Out the sides"],
      pot(x, y, p) {
        const a1 = 50 - p.ww / 2 - p.bw;
        const a2 = 50 - p.ww / 2;
        const b1 = 50 + p.ww / 2;
        const b2 = b1 + p.bw;
        const bar = p.Vb * (box(x, a1, a2, 0.12) + box(x, b1, b2, 0.12));
        const drop = -p.VD * clamp((x - a1) / (b2 - a1), 0, 1);
        return [bar + drop, (x > a1 && x < a2) || (x > b1 && x < b2) ? 1 : x > a2 && x < b1 ? 0 : 4];
      },
      labels: () => [[20, 6, "Emitter"], [80, 6, "Collector"], [50, 35, "double barrier"]],
      extra: () => "",
      note: [
        "Two thin barriers form a Fabry–Pérot cavity. At a resonance, the waves bouncing inside the well add up in the forward direction, and transmission approaches 1 even though each barrier alone passes little.",
        "The page sets the energy to the first resonance found on the transmission curve. Watch the cloud build up inside the well and leak out slowly, with a lifetime of about ħ/Γ. Move the energy off the peak and nearly everything reflects. Bias shifts the resonance down, which is the origin of negative differential resistance.",
      ],
      ref: "Sze, ch. 8 (tunnel devices, resonant tunneling diode).",
    },
    {
      id: "schottky", name: "Schottky contact",
      Lx: 100, Ly: 40, Nx: 256, Ny: 128, mode: "packet", E: 0.25, x0: 20, y0: 20, w: 30, ang: 0, sL: 7, Emax: 1.2,
      params: [["phiB", "Barrier height φ_B", 0.3, 1, 0.01, 0.6, "eV"], ["Wd", "Depletion width (falls with doping)", 2, 24, 0.5, 6, "nm"], ["Va", "Applied bias (forward +)", -0.3, 0.4, 0.01, 0, "V"]],
      sides: ["Reflected into Si", "Into the metal", "Out the sides", "Out the sides"],
      pot(x, y, p) {
        const xi = 62;
        const h = Math.max(p.phiB - p.Va, 0);
        let V;
        if (x >= xi) V = -1;
        else if (x > xi - p.Wd) V = h * ((x - (xi - p.Wd)) / p.Wd) ** 2;
        else V = 0;
        return [V, x >= xi ? 3 : 4];
      },
      labels: () => [[25, 6, "n-Si"], [82, 6, "metal"], [55, 35, "depletion"]],
      extra: (p) => `Semiconductor-side barrier ${(1000 * Math.max(p.phiB - p.Va, 0)).toFixed(0)} meV over ${p.Wd} nm`,
      note: [
        "The depletion region bends the band up into a barrier in front of the metal. With light doping the barrier is wide, so only electrons above its top get across (thermionic emission).",
        "Heavy doping shrinks the barrier to a few nanometres and electrons tunnel straight through (field emission). That is how ohmic contacts work. The wave that tunnels into the metal shortens sharply because its kinetic energy there is large.",
      ],
      ref: "Hu, ch. 4 (metal–semiconductor contacts, ohmic contacts); Sze, ch. 3.",
    },
    {
      id: "hemt", name: "HEMT (AlGaAs/GaAs)",
      Lx: 140, Ly: 48, Nx: 256, Ny: 128, mode: "beam", E: 0.08, x0: 16, y0: 29.5, w: 6, ang: 0, sL: 10, Emax: 0.6, mass: 0.067,
      params: [["VG", "Gate voltage V_G", -1, 0.5, 0.01, 0, "V"], ["VD", "Drain voltage V_DS", 0, 0.4, 0.01, 0.05, "V"], ["dEc", "Conduction-band offset ΔE_c", 0.1, 0.4, 0.01, 0.22, "eV"]],
      sides: ["Back to source", "Into the drain", "Into the gate side", "Into the buffer"],
      pot(x, y, p) {
        const g0 = 60;
        const g1 = 80;
        const ing = x > g0 && x < g1;
        const gx = box(x, g0, g1, 2);
        const phi = clamp(-0.05 - 0.35 * p.VG, -0.15, 0.5);
        const drop = -p.VD * sig(x - g1, 2);
        if (y < 8) return [ing ? 4 : 3.5, ing ? 2 : 1];
        if (y < 28) {
          const s = (y - 8) / 20;
          return [p.dEc + 0.58 * (1 - s) + 0.3 * Math.sin(Math.PI * s) + (phi * gx + drop) * s, 6];
        }
        return [phi * gx + drop + 0.25 * (1 - Math.exp(-(y - 28) / 7)), 0];
      },
      labels: () => [[70, 4, "gate (Schottky)"], [25, 4, "passivation"], [100, 18, "n-AlGaAs barrier, δ-doped donors"], [120, 32.5, "2DEG"], [70, 40, "undoped GaAs buffer"], [12, 37, "source side"], [128, 37, "drain side"]],
      extra: (p) => `Gate barrier under the gate ${(1000 * clamp(-0.05 - 0.35 * p.VG, -0.15, 0.5)).toFixed(0)} meV · ΔE_c = ${p.dEc.toFixed(2)} eV · GaAs m* = 0.067 m₀`,
      note: [
        "A high-electron-mobility transistor (HEMT, also called MODFET). Donors sit in the wide-gap AlGaAs; their electrons fall into the GaAs and collect in a thin triangular well at the heterointerface, the two-dimensional electron gas (2DEG). Separated from their donors, they scatter far less, which is the point of modulation doping.",
        "The 2DEG is a waveguide: the beam travels along the interface in its lowest subband. The gate is a Schottky contact. Making V_G negative raises a barrier under it and pinches the channel off; the part that reflects interferes with the incoming beam into standing fringes. GaAs's light mass (0.067 m₀) gives wavelengths four times longer than in silicon at the same energy.",
        "Raise the energy above ΔE_c and the electrons spill over into the AlGaAs: real-space transfer, the hot-electron effect that lowers mobility in HEMTs at high field.",
      ],
      ref: "Sze, Physics of Semiconductor Devices, ch. 7 (MODFET / HEMT, modulation doping, real-space transfer).",
    },
    {
      id: "lattice", name: "Si lattice [110]",
      Lx: 12, Ly: 12, Nx: 256, Ny: 256, mode: "beam", E: 2.4, x0: 2.4, y0: 6, w: 6, ang: 0, sL: 1.2, Emax: 7, atom: true,
      params: [["V0", "Pseudopotential depth", 0, 12, 0.1, 6, "eV"]],
      sides: ["Left edge", "Right edge", "Top edge", "Bottom edge"],
      pot: () => [0, 0],
      inLat: () => 1,
      labels: () => [[10.4, 0.8, "[1̄10] →"], [1.2, 10.8, "[001] ↓"]],
      extra: () => "Horizontal Bragg condition k = π/(a/√2) at E ≈ 2.55 eV for a free electron",
      note: [
        "Diamond-cubic silicon seen down [110]: atoms line up in paired columns, the 'dumbbells' seen in electron micrographs. The electron here is a bare electron in a model periodic potential.",
        "Near E ≈ 2.55 eV the wavelength matches twice the horizontal row spacing, the Bragg condition. Forward and back-scattered waves then lock into a standing wave pinned to the lattice. That is the origin of a band gap: the 1D transmission along an atom row drops to zero across a stop band. Tilt the beam to see diffracted beams leave at the Bragg angles.",
      ],
      ref: "Sze, ch. 1 (crystal structure, energy bands); Hu, ch. 1.",
    },
    {
      id: "interface", name: "Si/SiO₂ interface, atomistic",
      Lx: 12, Ly: 12, Nx: 256, Ny: 256, mode: "beam", E: 1.6, x0: 2.6, y0: 8.6, w: 3, ang: 30, sL: 1.2, Emax: 7, atom: true,
      params: [["V0", "Pseudopotential depth", 0, 12, 0.1, 5, "eV"], ["off", "Oxide band offset", 1, 4, 0.05, 3.1, "eV"]],
      sides: ["Left edge", "Right edge", "Into the oxide", "Bottom edge"],
      pot: (x, y, p) => [p.off * (1 - sig(y - 4, 0.12)), y < 4 ? 1 : 0],
      inLat: (x, y) => sig(y - 4, 0.12),
      labels: () => [[6, 1.6, "SiO₂ (amorphous, modelled as a barrier)"], [10.6, 11, "Si"]],
      extra: (p, m, E, ang) => `Normal energy E·sin²θ = ${(E * Math.sin((ang * Math.PI) / 180) ** 2).toFixed(2)} eV vs offset ${p.off} eV`,
      note: [
        "A beam inside the crystal hits the oxide. Its energy perpendicular to the interface is below the 3.1 eV offset, so it reflects totally. Incident and reflected beams cross and interfere into fringes parallel to the interface, with only an evanescent tail entering the oxide.",
        "The same physics in a MOSFET channel makes the wavefunction vanish at the interface. That is why the inversion charge peaks about 1 nm below the oxide and the effective oxide thickness T_inv exceeds T_ox.",
      ],
      ref: "Hu, ch. 5 (inversion-layer thickness, T_inv); Sze, ch. 4.",
    },
  ];

  /** Model pseudopotential for the atomistic views: a Gaussian on every atom of
   *  diamond-cubic Si seen down [110] (a = 0.5431 nm; rows a/√2 apart). */
  function siliconLattice(grid, Lx, Ly) {
    const a = 0.5431;
    const p = a / Math.SQRT2;
    const sg = 0.075;
    const basis = [[0, 0], [0, a / 4], [p / 2, a / 2], [p / 2, (3 * a) / 4]];
    const { Nx, Ny, dx, dy } = grid;
    const L = new Float32Array(Nx * Ny);
    const R = 4 * sg;
    for (let cy = -1; cy * a < Ly + a; cy++) {
      for (let cx = -1; cx * p < Lx + p; cx++) {
        for (const [bx, by] of basis) {
          const ax = cx * p + bx + 0.1;
          const ay = cy * a + by + 0.1;
          const i0 = Math.max(0, Math.floor((ax - R) / dx));
          const i1 = Math.min(Nx - 1, Math.ceil((ax + R) / dx));
          const j0 = Math.max(0, Math.floor((ay - R) / dy));
          const j1 = Math.min(Ny - 1, Math.ceil((ay + R) / dy));
          for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
              const ddx = (i + 0.5) * dx - ax;
              const ddy = (j + 0.5) * dy - ay;
              L[j * Nx + i] += Math.exp(-(ddx * ddx + ddy * ddy) / (2 * sg * sg));
            }
          }
        }
      }
    }
    let m = 0;
    for (let i = 0; i < L.length; i++) m += L[i];
    return { lat: L, mean: m / L.length };
  }

  /** One device: its grid, potential, wavefunction and source. */
  class DeviceSim {
    constructor(dev) {
      this.dev = dev;
      const atom = !!dev.atom;
      const wx = atom ? 1 : Math.max(3, 0.05 * dev.Lx);
      const wy = atom ? 1 : Math.max(3, 0.06 * dev.Ly);
      this.grid = new EI.Grid({ Lx: dev.Lx, Ly: dev.Ly, Nx: dev.Nx, Ny: dev.Ny, dt: atom ? 0.01 : 0.08, gam: atom ? 25 : 2, absorb: [wx, wx, wy, wy] });
      const N = this.grid.N;
      this.re = new Float64Array(N);
      this.im = new Float64Array(N);
      this.mat = new Uint8Array(N);
      this.avg = new Float32Array(N); // running time average of |ψ|²
      this.lost = [0, 0, 0, 0]; // probability absorbed at each edge
      this.t = 0;
      this.p = {};
      for (const q of dev.params) this.p[q[0]] = q[5];
      this.mass = dev.mass || 0.26;
      this.src = dev.mode;
      this.E = dev.E;
      this.ang = dev.ang;
      this.w = dev.w;
      if (atom) Object.assign(this, siliconLattice(this.grid, dev.Lx, dev.Ly));
      this.source = null;
    }

    /** Effective mass used by the solver: m₀ for the atomistic views. */
    get m() {
      return this.dev.atom ? 1 : this.mass;
    }

    /** Recompute V(x, y) and the materials from the current parameters. */
    buildPotential() {
      const { dev, p, grid, mat } = this;
      const { Nx, Ny, dx, dy, V } = grid;
      for (let j = 0; j < Ny; j++) {
        for (let i = 0; i < Nx; i++) {
          const x = (i + 0.5) * dx;
          const y = (j + 0.5) * dy;
          const k = j * Nx + i;
          const r = dev.pot(x, y, p);
          let v = r[0];
          if (dev.atom) v -= p.V0 * (this.lat[k] - this.mean) * dev.inLat(x, y, p);
          V[k] = v;
          mat[k] = r[1];
        }
      }
      grid.setPotential(V);
    }

    buildKinetic() {
      this.grid.setMass(this.m);
    }

    /** Wavevector (1/nm) of the source energy in the source region. */
    k0() {
      return Math.sqrt((this.E * this.m) / C);
    }

    /** Start again: a normalised Gaussian packet, or a continuous source. */
    launch() {
      const { dev, grid, re, im } = this;
      const { Nx, Ny, dx, dy } = grid;
      this.t = 0;
      this.lost = [0, 0, 0, 0];
      this.avg.fill(0);
      re.fill(0);
      im.fill(0);
      const k = this.k0();
      const th = (this.ang * Math.PI) / 180;
      const ux = Math.cos(th);
      const uy = -Math.sin(th);
      const sT = this.w / 2.355; // FWHM to standard deviation
      const sL = this.src === "beam" ? Math.max((1.2 * 2 * Math.PI) / k, dev.sL * 0.4) : dev.sL;
      const idx = [];
      const sr = [];
      const si = [];
      let n = 0;
      for (let j = 0; j < Ny; j++) {
        for (let i = 0; i < Nx; i++) {
          const X = (i + 0.5) * dx - dev.x0;
          const Y = (j + 0.5) * dy - dev.y0;
          const u = X * ux + Y * uy; // along the launch direction
          const v = -X * uy + Y * ux; // across it
          const g = Math.exp((-u * u) / (2 * sL * sL) - (v * v) / (2 * sT * sT));
          if (g < 1e-4) continue;
          const c = g * Math.cos(k * u);
          const s = g * Math.sin(k * u);
          const q = j * Nx + i;
          if (this.src === "packet") {
            re[q] = c;
            im[q] = s;
            n += g * g;
          } else {
            idx.push(q);
            sr.push(c);
            si.push(s);
          }
        }
      }
      if (this.src === "packet") {
        const f = 1 / Math.sqrt(n);
        for (let q = 0; q < re.length; q++) {
          re[q] *= f;
          im[q] *= f;
        }
        this.source = null;
      } else {
        this.source = { E: this.E, idx: Int32Array.from(idx), sr: Float64Array.from(sr), si: Float64Array.from(si) };
        this.amp = 0.02 / Math.sqrt(Math.max(1, idx.length));
      }
    }

    step() {
      this.grid.step(this.re, this.im, this.lost);
      if (this.source && this.source.idx.length) EI.inject(this.re, this.im, this.source, this.t, this.amp * this.grid.dt);
      this.t += this.grid.dt;
    }

    /** Probability still on the grid. */
    norm() {
      const { re, im } = this;
      let s = 0;
      for (let q = 0; q < re.length; q++) s += re[q] * re[q] + im[q] * im[q];
      return s;
    }

    /** Grid row nearest to height y (nm). */
    row(y) {
      return clamp(Math.floor(y / this.grid.dy), 0, this.grid.Ny - 1);
    }

    /** Band-edge profile along row j and its 1D transmission. */
    cut(y) {
      const { Nx, V, dx } = this.grid;
      const j = this.row(y);
      const Vc = Array.from(V.subarray(j * Nx, j * Nx + Nx));
      const t0 = C / (this.m * dx * dx);
      return { row: j, Vc, ...EI.transmissionCurve(Vc, t0, this.dev.Emax) };
    }
  }

  /** The resonance a device with res:true starts on: the first well-formed peak. */
  function firstResonance(peaks) {
    const p = peaks.find((q) => q[2] > 0.3) || peaks[0];
    return p ? p[0] : null;
  }

  Object.assign(EI, { DEVICES, DeviceSim, firstResonance, siliconLattice });
})((globalThis.EI = globalThis.EI || {}));
