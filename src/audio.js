import * as Tone from "tone";

let synths = [];

export function initSynths(numTracks) {
    disposeSynths();
    for (let i = 0; i < numTracks; i++) {
        const synth = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: "triangle" },
            envelope: { attack: 0.02, decay: 0.1, sustain: 0.3, release: 1 }
        }).toDestination();
        synth.volume.value = -12;
        synths.push(synth);
    }
}

export function disposeSynths() {
    synths.forEach(s => s.dispose());
    synths = [];
}

export function scheduleNotes(midi, fromTime = 0) {
    Tone.Transport.cancel();
    midi.tracks.forEach((track, i) => {
        const synth = synths[i];
        if (!synth) return;
        track.notes.forEach(note => {
            if (note.time >= fromTime) {
                Tone.Transport.schedule(time => {
                    synth.triggerAttackRelease(note.name, note.duration, time, note.velocity);
                }, `+${note.time - fromTime}`);
            }
        });
    });
}

export async function startTransport() {
    await Tone.start();
    Tone.Transport.start();
}

export function pauseTransport() {
    Tone.Transport.pause();
    synths.forEach(s => s.releaseAll());
}

export function stopTransport() {
    Tone.Transport.stop();
    Tone.Transport.cancel();
    synths.forEach(s => s.releaseAll());
}
