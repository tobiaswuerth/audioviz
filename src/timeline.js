const COLORS = ['#66FCF1', '#45A29E', '#E0A96D', '#DDC3A5', '#F2A900', '#F78888', '#90CCF4'];
const PADDING_Y = 20;

export function renderTimeline(canvas, midi, pixelsPerSecond) {
    const ctx = canvas.getContext("2d");
    if (!midi || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let minNote = 127, maxNote = 0;
    midi.tracks.forEach(t => t.notes.forEach(n => {
        if (n.midi < minNote) minNote = n.midi;
        if (n.midi > maxNote) maxNote = n.midi;
    }));
    minNote = Math.max(0, minNote - 5);
    maxNote = Math.min(127, maxNote + 5);
    const range = maxNote - minNote;
    if (range <= 0) return;

    const h = canvas.height - PADDING_Y * 2;
    const noteH = h / range;

    midi.tracks.forEach((track, ti) => {
        if (!track.notes.length) return;
        ctx.fillStyle = COLORS[ti % COLORS.length];
        track.notes.forEach(n => {
            const x = n.time * pixelsPerSecond;
            const w = Math.max(n.duration * pixelsPerSecond, 2);
            const y = PADDING_Y + h - (n.midi - minNote) * noteH;
            ctx.beginPath();
            ctx.roundRect(x, y - noteH, w, noteH, 4);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1;
            ctx.stroke();
        });
    });

    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '10px Inter';
    ctx.textAlign = 'left';
    for (let s = 0; s <= Math.ceil(midi.duration); s++) {
        const x = s * pixelsPerSecond;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
        if (s % 5 === 0) {
            const m = Math.floor(s / 60);
            const sec = s % 60;
            ctx.fillText(`${m}:${sec.toString().padStart(2, '0')}`, x + 5, 15);
        }
    }
}
