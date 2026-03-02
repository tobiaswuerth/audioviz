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
        playhead: $("playhead")
    };

    const engine = new PipelineEngine();
    const editor = new PipelineEditor(els.editorSection, engine);
    const renderer = new EntityRenderer(els.rendererContent);

    let midi = null;
    let playing = false;
    let startT = 0, pauseT = 0, curT = 0, rafId = null;

    // Seed: Active Notes → 3x Track Filter → Pulse & Split → Glow → Render
    const notes = engine.addNode('activeNotes', 20, 60);
    const filterSpawn = engine.addNode('trackFilter', 240, 0);
    filterSpawn.params.track = 1;  // bass → spawn
    const filterSplit = engine.addNode('trackFilter', 240, 120);
    filterSplit.params.track = 3;  // chords → split
    const filterColor = engine.addNode('trackFilter', 240, 240);
    filterColor.params.track = 5;  // melody → color modulation
    const pulse = engine.addNode('pulseSplit', 490, 30);
    const glow = engine.addNode('glow', 740, 30);
    glow.params.intensity = 2.5;
    const render = engine.addNode('render', 740, 180);
    render.params.trail = 0.1;

    engine.connect(notes.id, 'notes', filterSpawn.id, 'notes');
    engine.connect(notes.id, 'notes', filterSplit.id, 'notes');
    engine.connect(notes.id, 'notes', filterColor.id, 'notes');
    engine.connect(filterSpawn.id, 'notes', pulse.id, 'spawn');
    engine.connect(filterSplit.id, 'notes', pulse.id, 'split');
    engine.connect(filterColor.id, 'notes', pulse.id, 'colorMod');
    engine.connect(pulse.id, 'entities', glow.id, 'entities');
    engine.connect(glow.id, 'entities', render.id, 'entities');
    editor.rebuildFromEngine();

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
});
