# Binary Strobe

A brutalist audiovisual experience built with React Three Fiber. Inspired by Ryoji Ikeda and Nonotak Studio.

## Run

```bash
npm install
npm run dev
```

## Controls

Move your cursor to modulate:
- **X axis** → Filter cutoff (200-8000Hz) + grid density
- **Y axis** → Delay/reverb mix + wave amplitude

## Learning Tool Potential

This project exposes core audio synthesis concepts through real-time interaction:

- **Oscillators** — Kick drums use sine waves with pitch envelopes
- **Filters** — Cursor-controlled lowpass with resonance
- **Envelopes** — Attack/decay shaping on every sound
- **Effects** — Delay feedback and convolution reverb
- **Rhythm** — Euclidean patterns for mathematical groove

Future upgrades could add:
- Waveform visualizers for each sound
- Labelled parameter sliders with dB/Hz readouts
- Frequency spectrum analyzer
- MIDI input for external controllers
- Preset system for A/B comparison
- Export patterns to DAW

## Stack

Vite + React + Three.js (react-three-fiber) + Web Audio API
