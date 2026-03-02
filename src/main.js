import { Midi } from "@tonejs/midi";
import { initSynths, scheduleNotes, startTransport, pauseTransport, stopTransport } from "./audio.js";
import { renderTimeline } from "./timeline.js";
import { PipelineEngine } from "./nodes/engine.js";
import { PipelineEditor } from "./editor/editor.js";
import { EntityRenderer } from "./renderer.js";

const PPS = 100;
const $ = id => document.getElementById(id);

document.addEventListener("DOMContentLoaded", () => {
    const els = {
        upload: $("midi-upload"),
        uploadLabel: $("upload-label"),
        trackInfo: $("track-info"),
        canvas: $("timeline-canvas"),
        container: $("timeline-container"),
        play: $("play-btn"),
        pause: $("pause-btn"),
        reset: $("reset-btn"),
        editorSection: $("editor-section"),
        rendererContent: $("renderer-content"),
        placeholder: $("renderer-placeholder"),
        playhead: $("playhead"),
        midiDebug: $("midi-debug")
    };

    const engine = new PipelineEngine();
    const editor = new PipelineEditor(els.editorSection, engine);
    const renderer = new EntityRenderer(els.rendererContent);

    let midi = null;
    let playing = false;
    let startT = 0, pauseT = 0, curT = 0, rafId = null;

    // ═══════════════════════════════════════════════════════════════════
    // "Celestial Orchestra" — all 9 tracks, all 14 node types
    //
    // Layer 1 (Flute T0):   radial circles → Set Color (pitch HSL)
    // Layer 2 (Guitar T3):  rhythm bars → height from Note Property → Map Range
    // Layer 3 (Piano T4):   random shimmer circles → Scale (sine-modulated)
    // Layer 4 (Drums T7):   Pulse & Split (bass T1 spawn, drums split, choir T6 color)
    // Math:                 Time → Sine, T8 count → Add → Multiply → Scale factor
    // Final:                3× Merge → Glow → Render
    // ═══════════════════════════════════════════════════════════════════

    // ── Sources ──────────────────────────────────────────────
    const notes = engine.addNode('activeNotes', 0, 0);
    const time = engine.addNode('time', 0, 0);

    // ── Track Filters (7 tracks) ─────────────────────────────
    const tFlute = engine.addNode('trackFilter', 0, 0);  // T0 Flute (melody)
    tFlute.params.track = 0;

    const tBass = engine.addNode('trackFilter', 0, 0);  // T1 Bass (pulse spawn)
    tBass.params.track = 1;

    const tGuitar = engine.addNode('trackFilter', 0, 0);  // T3 Acoustic Guitar (rhythm bars)
    tGuitar.params.track = 3;

    const tPiano = engine.addNode('trackFilter', 0, 0);  // T4 Piano (shimmer)
    tPiano.params.track = 4;

    const tChoir = engine.addNode('trackFilter', 0, 0);  // T6 Choir (color mod)
    tChoir.params.track = 6;

    const tDrums = engine.addNode('trackFilter', 0, 0);  // T7 Jazz Kit (split trigger)
    tDrums.params.track = 7;

    const tSingle = engine.addNode('trackFilter', 0, 0);  // T8 Piano single (math input)
    tSingle.params.track = 8;

    // ── Math backbone ────────────────────────────────────────
    const sine = engine.addNode('sine', 0, 0);             // Oscillation
    sine.params.frequency = 0.5;
    sine.params.amplitude = 8;

    const noteProp = engine.addNode('noteProperty', 0, 0); // Guitar velocity extractor
    noteProp.params.property = 'velocity';

    const mapRange = engine.addNode('mapRange', 0, 0);     // Velocity → bar height
    mapRange.params.inMin = 0;
    mapRange.params.inMax = 10;
    mapRange.params.outMin = 4;
    mapRange.params.outMax = 30;

    const addNode = engine.addNode('add', 0, 0);           // T8 note count + offset
    addNode.params.a = 0;
    addNode.params.b = 1;

    const mult = engine.addNode('multiply', 0, 0);         // Scale modulation
    mult.params.a = 1;
    mult.params.b = 0.4;

    // ── Generators ───────────────────────────────────────────
    // Layer 1: Flute → floating radial orbs
    const fluteCircles = engine.addNode('spawnCircle', 0, 0);
    fluteCircles.params.layout = 'radial';
    fluteCircles.params.radius = 12;
    fluteCircles.params.color = '#90CCF4';

    // Layer 2: Guitar → dense pitch bars
    const guitarRects = engine.addNode('spawnRect', 0, 0);
    guitarRects.params.width = 18;
    guitarRects.params.height = 6;
    guitarRects.params.color = '#E0A96D';

    // Layer 3: Piano → random shimmer dots
    const pianoCircles = engine.addNode('spawnCircle', 0, 0);
    pianoCircles.params.layout = 'random';
    pianoCircles.params.radius = 8;
    pianoCircles.params.color = '#C678DD';

    // Layer 4: Center pulse (bass spawn, drums split, choir color)
    const pulse = engine.addNode('pulseSplit', 0, 0);
    pulse.params.growRate = 1.8;
    pulse.params.splitSpeed = 3.5;
    pulse.params.maxRadius = 200;
    pulse.params.baseColor = '#F78888';

    // ── Transforms ───────────────────────────────────────────
    const setColor = engine.addNode('setColor', 0, 0);     // Pitch HSL on flute
    setColor.params.mode = 'pitch';

    const scale = engine.addNode('scale', 0, 0);           // Sine-modulated piano scale
    scale.params.factor = 1.5;

    // ── Merges ───────────────────────────────────────────────
    const merge1 = engine.addNode('merge', 0, 0);          // Flute + Guitar
    const merge2 = engine.addNode('merge', 0, 0);          // Above + Piano
    const merge3 = engine.addNode('merge', 0, 0);          // Above + Pulse arcs

    // ── Final output ─────────────────────────────────────────
    const glow = engine.addNode('glow', 0, 0);
    glow.params.intensity = 2.2;

    const render = engine.addNode('render', 0, 0);
    render.params.trail = 0.06;

    // ══════════  WIRING  ══════════

    // Fan out Active Notes → all 7 track filters
    engine.connect(notes.id, 'notes', tFlute.id, 'notes');
    engine.connect(notes.id, 'notes', tBass.id, 'notes');
    engine.connect(notes.id, 'notes', tGuitar.id, 'notes');
    engine.connect(notes.id, 'notes', tPiano.id, 'notes');
    engine.connect(notes.id, 'notes', tChoir.id, 'notes');
    engine.connect(notes.id, 'notes', tDrums.id, 'notes');
    engine.connect(notes.id, 'notes', tSingle.id, 'notes');

    // Time → Sine Wave → flute circle radius modulation
    engine.connect(time.id, 'seconds', sine.id, 'value');
    engine.connect(sine.id, 'result', fluteCircles.id, 'radius');

    // LAYER 1: Flute → circles → Set Color (pitch rainbow)
    engine.connect(tFlute.id, 'notes', fluteCircles.id, 'notes');
    engine.connect(fluteCircles.id, 'entities', setColor.id, 'entities');

    // LAYER 2: Guitar → Note Property → count → Map Range → Rect height
    engine.connect(tGuitar.id, 'notes', noteProp.id, 'notes');
    engine.connect(tGuitar.id, 'notes', guitarRects.id, 'notes');
    engine.connect(tGuitar.id, 'count', mapRange.id, 'value');
    engine.connect(mapRange.id, 'result', guitarRects.id, 'height');

    // LAYER 3: Piano → circles → Scale (sine-modulated via T8 math chain)
    engine.connect(tPiano.id, 'notes', pianoCircles.id, 'notes');
    engine.connect(pianoCircles.id, 'entities', scale.id, 'entities');
    // T8 single piano count → Add(+1) → Multiply(×0.4) → Scale factor
    engine.connect(tSingle.id, 'count', addNode.id, 'a');
    engine.connect(addNode.id, 'result', mult.id, 'a');
    engine.connect(mult.id, 'result', scale.id, 'factor');

    // LAYER 4: Pulse & Split — bass spawns, drums split, choir shifts color
    engine.connect(tBass.id, 'notes', pulse.id, 'spawn');
    engine.connect(tDrums.id, 'notes', pulse.id, 'split');
    engine.connect(tChoir.id, 'notes', pulse.id, 'colorMod');

    // Merge chain: Flute + Guitar → + Piano → + Pulse
    engine.connect(setColor.id, 'entities', merge1.id, 'a');
    engine.connect(guitarRects.id, 'entities', merge1.id, 'b');
    engine.connect(merge1.id, 'entities', merge2.id, 'a');
    engine.connect(scale.id, 'entities', merge2.id, 'b');
    engine.connect(merge2.id, 'entities', merge3.id, 'a');
    engine.connect(pulse.id, 'entities', merge3.id, 'b');

    // Final: Merge → Glow → Render
    engine.connect(merge3.id, 'entities', glow.id, 'entities');
    engine.connect(glow.id, 'entities', render.id, 'entities');

    editor.autoAlign();

    const resize = () => {
        if (!midi) return;
        els.canvas.height = els.container.clientHeight;
        els.canvas.width = Math.max(els.container.clientWidth, midi.duration * PPS);
        renderTimeline(els.canvas, midi, PPS);
    };
    window.addEventListener("resize", () => midi && resize());

    // MIDI load
    els.upload.addEventListener("change", async e => {
        const file = e.target.files[0];
        if (!file) return;
        els.uploadLabel.textContent = "Loading...";
        try {
            midi = new Midi(await file.arrayBuffer());
            const active = midi.tracks.filter(t => t.notes.length > 0).length;
            els.trackInfo.textContent = `${file.name} (${active} tracks, ${midi.duration.toFixed(1)}s)`;
            els.uploadLabel.textContent = "Load MIDI";
            initSynths(midi.tracks.length);
            [els.play, els.pause, els.reset].forEach(b => b.disabled = false);
            resetState();
            resize();
            populateDebug(midi);
        } catch (err) {
            console.error(err);
            els.trackInfo.textContent = "Error loading file.";
            els.uploadLabel.textContent = "Try Again";
        }
    });

    const resetState = () => {
        playing = false;
        pauseT = curT = 0;
        if (rafId) cancelAnimationFrame(rafId);
        stopTransport();
        engine.clearMemory();
        renderer.clear();
        els.placeholder.style.display = "block";
        els.playhead.style.display = "none";
        els.playhead.style.transform = 'translateX(0)';
    };

    els.play.addEventListener("click", async () => {
        if (!midi || playing) return;
        playing = true;
        scheduleNotes(midi, pauseT);
        await startTransport();
        startT = performance.now() - pauseT * 1000;
        els.placeholder.style.display = "none";
        els.playhead.style.display = "block";
        tick();
    });

    els.pause.addEventListener("click", () => {
        if (!playing) return;
        playing = false;
        pauseT = curT;
        pauseTransport();
        if (rafId) cancelAnimationFrame(rafId);
    });

    els.reset.addEventListener("click", () => {
        resetState();
        if (midi) renderTimeline(els.canvas, midi, PPS);
    });

    function getActiveNotes(time) {
        const notes = [];
        midi.tracks.forEach((track, ti) => {
            track.notes.forEach(n => {
                if (time >= n.time && time <= n.time + n.duration) {
                    notes.push({
                        track: ti, midi: n.midi, name: n.name,
                        velocity: n.velocity, duration: n.duration,
                        time: n.time, progress: (time - n.time) / n.duration
                    });
                }
            });
        });
        return notes;
    }

    const tick = () => {
        if (!playing) return;
        curT = (performance.now() - startT) / 1000;
        if (curT >= midi.duration) { resetState(); return; }

        const state = { time: curT, activeNotes: getActiveNotes(curT) };
        const output = engine.evaluate(state);
        renderer.render(output);

        const px = curT * PPS;
        els.playhead.style.transform = `translateX(${px}px)`;
        const vw = els.container.clientWidth;
        const sl = els.container.scrollLeft;
        if (px > sl + vw * 0.8 || px < sl) els.container.scrollLeft = px - vw * 0.5;

        rafId = requestAnimationFrame(tick);
    };

    function populateDebug(m) {
        const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const toName = n => noteNames[n % 12] + (Math.floor(n / 12) - 1);
        const lines = [];
        lines.push(`═ MIDI FILE INFO ═`);
        lines.push(`Duration: ${m.duration.toFixed(2)}s`);
        lines.push(`Tracks:   ${m.tracks.length}`);
        if (m.header.tempos?.length) {
            lines.push(`Tempo:    ${Math.round(m.header.tempos[0].bpm)} BPM`);
        }
        if (m.header.timeSignatures?.length) {
            const ts = m.header.timeSignatures[0];
            lines.push(`Time Sig: ${ts.timeSignature[0]}/${ts.timeSignature[1]}`);
        }
        lines.push(`PPQ:      ${m.header.ppq}`);
        lines.push('');

        m.tracks.forEach((t, i) => {
            if (t.notes.length === 0) return;
            const midis = t.notes.map(n => n.midi);
            const lo = Math.min(...midis);
            const hi = Math.max(...midis);
            const dur = t.notes.reduce((s, n) => Math.max(s, n.time + n.duration), 0);
            lines.push(`── Track ${i} ──`);
            if (t.name) lines.push(`  Name:    ${t.name}`);
            if (t.instrument?.name) lines.push(`  Instr:   ${t.instrument.name}`);
            lines.push(`  Channel: ${t.channel ?? '—'}`);
            lines.push(`  Notes:   ${t.notes.length}`);
            lines.push(`  Range:   ${toName(lo)} – ${toName(hi)}`);
            lines.push(`  Dur:     ${dur.toFixed(1)}s`);
            lines.push('');
        });
        els.midiDebug.value = lines.join('\n');
    }
});
