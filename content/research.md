---
title: Research
description: Radiation effects testing at CERN and Vanderbilt ISDE, cleanroom fabrication at VINSE, and high-voltage systems for the Vanderbilt Fusion Project.
label: Radiation effects · fabrication · high voltage
lede: Where I have worked, what I measured or built, and what came of it. Figures are as reported in my presentations.
nav-research: true
kind: research
---

## Single-event transients in an LDO regulator {#cern}

[HEARTS @ CERN · R2E project · May – August 2026 · Meyrin, Switzerland]{.meta}

I arranged a bilateral CERN–Vanderbilt agreement to spend the summer with the HEARTS team in CERN's Radiation to Electronics (R2E) group under Dr. Rubén García Alia. The work characterized single-event transients (SETs) in the LT3083, an adjustable low-dropout linear regulator, using two-photon absorption (TPA) laser testing on the SEREEL2 bench.

A femtosecond pulse focused inside the silicon deposits charge only at its focal point, so the beam can be stepped across a die to show which structures upset the output and how badly.

::: figures
::: cell
[900 × 300 µm]{.v}[die region mapped]{.k}
:::
::: cell
[4 µm]{.v}[raster pitch]{.k}
:::
::: cell
[830 pJ]{.v}[pulse energy]{.k}
:::
::: cell
[~200 fs]{.v}[pulse width]{.k}
:::
:::

Two behaviors stood out:

- **Recoverable overshoots.** The output jumped by about 3.7 V and decayed back over roughly 40 µs.
- **Persistent offsets.** At some sites the output settled about 0.4 V away from nominal and stayed there.

I presented the results to CERN's SY-STI-BMP radiation physics group.

## Lab RaTTS: a radiation test training simulator {#ratts}

[Institute for Space and Defense Electronics (ISDE), Vanderbilt · 2024 –]{.meta}

The Laboratory Radiation Test Training Simulator is hardware for teaching researchers how single-event effects testing is done before they spend beam time at a cyclotron. With Dr. Andrew Sternberg I documented the test process and made detailed SOLIDWORKS drawings of the simulator's hardware. I also wrote the Raspberry Pi software that drives the staging platform's stepper motors and limit switches, and did the electrical integration. The remaining work is tying the platform controls into the TAMU cyclotron's operator controls. I summarized the summer's work in a poster for VUSE faculty.

## Cleanroom fabrication {#vinse}

[Vanderbilt Institute of Nanoscale Science and Engineering (VINSE) · 2024 – 2026]{.meta}

Associate tech crew in a Class 100/1000 cleanroom, trained in its operating and maintenance procedures, photolithography and wafer preparation, and working toward certification on the processes used for GaN HEMT devices. On my own time there I am developing a process for planar NPN bipolar transistors without in-house doping. See [Projects](/projects/#bjt).

## High voltage for the Helios Mk.1 fusor {#fusion}

[Vanderbilt Fusion Project · Electronics Specialist · 2023 –]{.meta}

I joined in my first semester with experience from a fusor I built in high school. I refurbished a power supply from the 1970s to deliver 50 kV at 10 mA for the inertial electrostatic confinement chamber, then designed and integrated the high-voltage control, measurement and emergency systems, taking the Helios Mk.1 from design to full operation. I have presented the project to researchers and industry, including at Oak Ridge National Laboratory, Reliable Microsystems, and UT Energy Week.
