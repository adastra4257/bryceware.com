---
title: Projects
description: Hardware, radio and software projects by Bryce Ware, from satellite receivers and a fusor to a planning agent with its own e-ink reader.
label: Current and past work, newest first
lede: Things I built because I wanted to know how they worked. Some are finished, a few are waiting on parts.
nav-projects: true
kind: projects
---

## Current

::: entries
::: {.entry #interference}
::: meta
[2026]{}
[Active]{.status}
:::
::: body
### Electron Interference Explorer

Interactive figures of a coherent electron in device cross-sections (a nanosheet stack, a FinFET, a resonant-tunnelling diode, a HEMT and more) and inside the transistors of an inverter, an amplifier, a ring oscillator and an SRAM cell as they switch. A split-operator solver of the time-dependent Schrödinger equation runs in the page; a test suite checks the physics against independent results. [Open the explorer](/interference/).
:::
:::

::: {.entry #leo}
::: meta
[2026]{}
[Active]{.status}
:::
::: body
### Leo

A planning agent in three parts: a Python service that keeps the list and runs the day's schedule, an iOS app with widgets, and firmware for a small e-ink reader (a fork of CrossPoint for the Xteink X4) that syncs the list over Bluetooth and works offline. Claude is used for judgment only; the program enforces the rules. [More about Leo](/leo/).
:::
:::

::: {.entry #handheld}
::: meta
[In progress]{.status}
:::
::: body
### Pocket Linux terminal with FSK text

A calculator-sized Linux computer that can send text over FSK, so the university's amateur radio club can talk keyboard to keyboard through the campus repeater. It also works as a plain terminal for testing. The goal is a design other members can build cheaply and reproduce.
:::
:::

::: {.entry #bjt}
::: meta
[In progress]{.status}
:::
::: body
### Planar NPN transistor, from bare wafer

A process for making working pn junctions, and then BJTs, in the VINSE cleanroom without in-house doping capability. The end goal is a transistor I fabricated myself that works on an ordinary breadboard.
:::
:::

::: {.entry #goes}
::: meta
[2023 –]{}
[On hold]{.status}
:::
::: body
### GOES-16 receiver

A step up from polar weather satellites to a geostationary one. I received weather-data files with GOES Tools but too many packets dropped; the next step is a dedicated GOES filter and a better antenna site.
:::
:::
:::

## Past

::: entries
::: {.entry #helios}
::: meta
[Jan 2024]{}
:::
::: body
### 50 kV supply for the Helios Mk.1 fusor

A 1970s high-voltage supply refurbished to 50 kV at 10 mA, with new controls and interlocks. Written up under [Research](/research/#fusion).
:::
:::

::: {.entry #doorbell}
::: meta
[Oct 2023]{}
:::
::: body
### Two-555 doorbell

One 555 timer gating a second, with adjustable square waves so people on my dorm floor could change the chime.
:::
:::

::: {.entry #electrathon}
::: meta
[Sep 2022]{}
:::
::: body
### Electrathon vehicle

My own electric race car, built to race other schools in the Technology Student Association, with a hub motor and an unconventional battery chemistry. Done as an independent project in Engineering III.
:::
:::

::: {.entry #noaa}
::: meta
[Jun 2022]{}
:::
::: body
### NOAA weather satellite antenna

A homemade double-cross antenna tuned for NOAA's APT weather satellites, receiving images as they passed overhead, decoded with open-source software on a Raspberry Pi running Linux. Omnidirectional, so it could be left in place to collect passes.
:::
:::

::: {.entry #dashboard}
::: meta
[Dec 2021]{}
:::
::: body
### Telemetry for an electric race car

A Raspberry Pi and Arduino data system for the Technology Student Association's electric vehicle, recording each race so the team could see what the car was doing.
:::
:::

::: {.entry #fusor}
::: meta
[Summer 2019]{}
:::
::: body
### A first fusor

A small electrostatic confinement reactor from a common hobbyist design, run at 20 kV without deuterium. It is the reason I try to answer questions by building something.
:::
:::
:::
