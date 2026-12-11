---
title: C. Bryce Ware
head-title: Bryce Ware · Electrical & Computer Engineering
description: Electrical and computer engineering at Vanderbilt University. Radiation effects in electronics, high-voltage systems, and radio.
label: Electrical & Computer Engineering · Vanderbilt University
lede: I work on radiation effects in electronics, measuring how single particles and laser pulses upset circuits, and on the hardware used to test them. Before that, high-voltage systems for a fusion experiment and satellite receivers built from scratch.
hero: true
kind: home
---

::: intro
::: cell
[Summary]{.label}
:::
::: cell
Most recently a visiting scientist with the HEARTS team at CERN, where I characterized single-event transients in a linear regulator using two-photon absorption laser testing. At Vanderbilt I have worked with the Institute for Space and Defense Electronics since 2024, trained in the VINSE cleanroom, and built the high-voltage controls for the Vanderbilt Fusion Project's Helios Mk.1 fusor.

The aim is electronics for spacecraft: parts and circuits that keep working in the radiation environments where they are hardest to repair.
:::
:::

## Experience

::: ledger
| | | |
|---|---|---|
| 2026 May – Aug | Visiting Scientist | HEARTS group, CERN · Meyrin, Switzerland |
| 2024 – | Engineering Intern | Institute for Space and Defense Electronics, Vanderbilt |
| 2024 – 2026 | Associate Tech Crew | Vanderbilt Institute of Nanoscale Science and Engineering |
| 2023 – | Electronics Specialist | Vanderbilt Fusion Project |
:::

[Full CV](/cv/){.button}

## Selected work

::: work
::: card
[CERN · 2026]{.label}

### Single-event transients in an LDO regulator

```{=html}
<svg class="scope" viewBox="0 0 360 130" role="img" aria-label="Sketch: output voltage jumps about 3.7 volts above nominal when the laser pulse lands, then decays back over roughly 40 microseconds.">
<path class="grid" d="M40,14V112 M71,14V112 M102,14V112 M133,14V112 M164,14V112 M195,14V112 M226,14V112 M257,14V112 M288,14V112 M319,14V112 M350,14V112 M40,14H350 M40,32H350 M40,50H350 M40,68H350 M40,86H350 M40,104H350"/>
<path class="ref" d="M40,86H350"/>
<path class="trace" d="M40.0,86.0 L91.7,86.0 L93.2,34.2 L94.2,34.2 L98.1,39.6 L102.0,44.5 L105.9,48.9 L109.8,52.8 L113.6,56.3 L117.5,59.4 L121.4,62.2 L125.2,64.7 L129.1,66.9 L133.0,68.9 L136.9,70.7 L140.8,72.3 L144.6,73.8 L148.5,75.1 L152.4,76.2 L156.2,77.2 L160.1,78.2 L164.0,79.0 L167.9,79.7 L171.8,80.4 L175.6,81.0 L179.5,81.5 L183.4,82.0 L187.2,82.4 L191.1,82.8 L195.0,83.1 L198.9,83.4 L202.8,83.7 L206.6,83.9 L210.5,84.2 L214.4,84.3 L218.2,84.5 L222.1,84.7 L226.0,84.8 L229.9,84.9 L233.8,85.1 L237.6,85.2 L241.5,85.2 L245.4,85.3 L249.2,85.4 L253.1,85.5 L257.0,85.5 L260.9,85.6 L264.8,85.6 L268.6,85.7 L272.5,85.7 L276.4,85.7 L280.2,85.7 L284.1,85.8 L288.0,85.8 L291.9,85.8 L295.8,85.8 L299.6,85.9 L303.5,85.9 L307.4,85.9 L311.2,85.9 L315.1,85.9 L319.0,85.9 L322.9,85.9 L326.8,85.9 L330.6,85.9 L334.5,85.9 L338.4,86.0 L342.2,86.0 L346.1,86.0 L350.0,86.0"/>
<text x="98" y="30">+3.7 V</text>
<text x="146" y="104">~40 µs to recover</text>
<text x="40" y="126">sketch from reported values, not data</text>
<text x="300" y="80">V_out</text>
</svg>
```

Mapped a 900 × 300 µm region of an LT3083 die at 4 µm pitch with a femtosecond laser, and found recoverable output overshoots near 3.7 V alongside persistent offsets near 0.4 V.

::: more
[Research notes](/research/#cern)
:::
:::

::: card
[Vanderbilt Fusion Project · 2023 –]{.label}

### High voltage for the Helios Mk.1 fusor

Refurbished a 1970s supply to deliver 50 kV at 10 mA, then designed the control, measurement and emergency-shutdown systems that took the fusor from design to full operation.

::: more
[Research notes](/research/#fusion)
:::
:::

::: card
[ISDE · 2024 –]{.label}

### Lab RaTTS, a radiation test training simulator

Hardware for training researchers in single-event effects testing: SOLIDWORKS drawings of the simulator, Raspberry Pi control of the staging platform, and integration with the TAMU cyclotron's operator controls.

::: more
[Research notes](/research/#ratts)
:::
:::

::: card
[Software · 2026]{.label}

### Leo, a planning agent

An iOS app, a background service and firmware for a small e-ink reader that together keep a list, plan the day, and hand over one first move each morning.

::: more
[About Leo](/leo/)
:::
:::

::: {.card .wide}
[Software · 2026]{.label}

### Electron Interference Explorer

Electrons moving through textbook semiconductor devices, and through the transistors of running CMOS circuits, solved from the time-dependent Schrödinger equation as you watch. It runs in the browser, works offline, and installs on Linux and macOS.

::: more
[Open the explorer](/interference/)
:::
:::
:::

::: band
## Tools

::: bench
::: cell
#### Design and simulation

- KiCad, Altium, EasyEDA
- LTspice
- KLayout
- SOLIDWORKS
:::
::: cell
#### Lab

- Two-photon absorption laser testing
- Class 100/1000 cleanroom: photolithography, wafer prep
- High-voltage supplies and interlocks
- Software-defined radio
:::
::: cell
#### Software

- Linux
- Python, Java, Swift
- Mathematica
:::
::: cell
#### Also

- IEEE Nuclear and Plasma Sciences Society
- Amateur radio, Technician class
- French, A2
:::
:::
:::

## Contact {#contact}

::: contact
::: cell
[Email]{.label}

[conner.b.ware@vanderbilt.edu](mailto:conner.b.ware@vanderbilt.edu)
:::
::: cell
[LinkedIn]{.label}

[linkedin.com/in/bryce-ware](https://www.linkedin.com/in/bryce-ware)
:::
::: cell
[CV]{.label}

[bryceware.com/cv](/cv/)
:::
:::
