# Audio Visualizer Pro

A browser-based tool for creating real-time generative visuals driven by MIDI data. Built for VJs and visual artists who want to craft stunning audio-reactive visualizations for individual tracks or full sets.

## What It Does

Load a MIDI file, hit Play, and watch a visualization respond to the music in real time — with audio playback via Tone.js synthesis. The core of the tool is a **node-based pipeline editor** (inspired by ComfyUI) where you build visualization logic by dragging, connecting, and configuring building blocks.

## Features

- **MIDI Timeline** — Canvas-rendered piano roll showing all tracks, with a smooth DOM playhead
- **Audio Playback** — Tone.js polyphonic synthesis plays back MIDI notes in sync
- **Node Pipeline Editor** — Drag nodes from a toolbox, wire them together, tweak parameters inline
- **Real-Time Entity Renderer** — Canvas-based renderer draws circles, arcs, rectangles with glow and trails

## Node Types

| Category | Nodes |
|---|---|
| **Sources** | Active Notes, Time, Note Property, Track Filter |
| **Math** | Multiply, Add, Map Range, Sine Wave |
| **Generators** | Spawn Circle, Spawn Rect, Pulse & Split |
| **Transforms** | Scale, Set Color, Glow, Merge |
| **Output** | Render |

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, load a `.mid` file, and press **Play**.

## Tech Stack

- **Vite** — dev server & bundler
- **Tone.js** — audio synthesis
- **@tonejs/midi** — MIDI file parsing
- Vanilla JS, HTML, CSS — no framework
