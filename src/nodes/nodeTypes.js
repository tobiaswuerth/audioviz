export const PORT_TYPES = {
    NUMBER: 'number',
    NOTES: 'notes',
    ENTITIES: 'entities',
    COLOR: 'color',
    TRIGGER: 'trigger',
    NUMBERS: 'numbers'
};

export const CATEGORIES = {
    SOURCE: { id: 'source', label: 'Sources', color: '#45A29E' },
    MATH: { id: 'math', label: 'Math', color: '#E0A96D' },
    GENERATOR: { id: 'generator', label: 'Generators', color: '#66FCF1' },
    TRANSFORM: { id: 'transform', label: 'Transforms', color: '#F2A900' },
    OUTPUT: { id: 'output', label: 'Output', color: '#F78888' }
};

const NODE_TYPES = {
    activeNotes: {
        id: 'activeNotes',
        label: 'Active Notes',
        category: CATEGORIES.SOURCE,
        inputs: [],
        outputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES },
            { id: 'count', label: 'Count', type: PORT_TYPES.NUMBER }
        ],
        defaults: {},
        process: (inputs, params, state) => ({
            notes: state.activeNotes,
            count: state.activeNotes.length
        })
    },

    time: {
        id: 'time',
        label: 'Time',
        category: CATEGORIES.SOURCE,
        inputs: [],
        outputs: [
            { id: 'seconds', label: 'Seconds', type: PORT_TYPES.NUMBER }
        ],
        defaults: {},
        process: (inputs, params, state) => ({
            seconds: state.time
        })
    },

    noteProperty: {
        id: 'noteProperty',
        label: 'Note Property',
        category: CATEGORIES.SOURCE,
        inputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES }
        ],
        outputs: [
            { id: 'values', label: 'Values', type: PORT_TYPES.NUMBERS }
        ],
        defaults: { property: 'velocity' },
        params: [
            { id: 'property', label: 'Property', type: 'select', options: ['velocity', 'midi', 'track', 'duration', 'progress'] }
        ],
        process: (inputs, params) => ({
            values: (inputs.notes || []).map(n => n[params.property] ?? 0)
        })
    },

    multiply: {
        id: 'multiply',
        label: 'Multiply',
        category: CATEGORIES.MATH,
        inputs: [
            { id: 'a', label: 'A', type: PORT_TYPES.NUMBER },
            { id: 'b', label: 'B', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'result', label: 'Result', type: PORT_TYPES.NUMBER }
        ],
        defaults: { a: 1, b: 1 },
        process: (inputs, params) => ({
            result: (inputs.a ?? params.a) * (inputs.b ?? params.b)
        })
    },

    add: {
        id: 'add',
        label: 'Add',
        category: CATEGORIES.MATH,
        inputs: [
            { id: 'a', label: 'A', type: PORT_TYPES.NUMBER },
            { id: 'b', label: 'B', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'result', label: 'Result', type: PORT_TYPES.NUMBER }
        ],
        defaults: { a: 0, b: 0 },
        process: (inputs, params) => ({
            result: (inputs.a ?? params.a) + (inputs.b ?? params.b)
        })
    },

    mapRange: {
        id: 'mapRange',
        label: 'Map Range',
        category: CATEGORIES.MATH,
        inputs: [
            { id: 'value', label: 'Value', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'result', label: 'Result', type: PORT_TYPES.NUMBER }
        ],
        defaults: { inMin: 0, inMax: 1, outMin: 0, outMax: 100 },
        params: [
            { id: 'inMin', label: 'In Min', type: 'number' },
            { id: 'inMax', label: 'In Max', type: 'number' },
            { id: 'outMin', label: 'Out Min', type: 'number' },
            { id: 'outMax', label: 'Out Max', type: 'number' }
        ],
        process: (inputs, params) => {
            const v = inputs.value ?? 0;
            const t = Math.max(0, Math.min(1, (v - params.inMin) / (params.inMax - params.inMin || 1)));
            return { result: params.outMin + t * (params.outMax - params.outMin) };
        }
    },

    sine: {
        id: 'sine',
        label: 'Sine Wave',
        category: CATEGORIES.MATH,
        inputs: [
            { id: 'value', label: 'Input', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'result', label: 'Result', type: PORT_TYPES.NUMBER }
        ],
        defaults: { frequency: 1, amplitude: 1 },
        params: [
            { id: 'frequency', label: 'Freq', type: 'number' },
            { id: 'amplitude', label: 'Amp', type: 'number' }
        ],
        process: (inputs, params) => ({
            result: Math.sin((inputs.value ?? 0) * params.frequency) * params.amplitude
        })
    },

    spawnCircle: {
        id: 'spawnCircle',
        label: 'Spawn Circle',
        category: CATEGORIES.GENERATOR,
        inputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES },
            { id: 'radius', label: 'Radius', type: PORT_TYPES.NUMBER },
            { id: 'color', label: 'Color', type: PORT_TYPES.COLOR }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { radius: 20, color: '#66FCF1', layout: 'pitch' },
        params: [
            { id: 'radius', label: 'Radius', type: 'number' },
            { id: 'color', label: 'Color', type: 'color' },
            { id: 'layout', label: 'Layout', type: 'select', options: ['pitch', 'radial', 'random'] }
        ],
        process: (inputs, params, state, memory) => {
            const notes = inputs.notes || [];
            const baseR = inputs.radius ?? params.radius;
            const baseColor = inputs.color ?? params.color;
            if (!memory.pool) memory.pool = new Map();

            const active = new Set();
            notes.forEach(n => {
                const key = `${n.track}-${n.midi}-${n.time.toFixed(3)}`;
                active.add(key);
                if (!memory.pool.has(key)) {
                    let x, y;
                    if (params.layout === 'pitch') {
                        x = ((n.midi - 20) / 88);
                        y = 0.3 + Math.random() * 0.4;
                    } else if (params.layout === 'radial') {
                        const angle = (n.midi / 127) * Math.PI * 2;
                        x = 0.5 + Math.cos(angle) * 0.3;
                        y = 0.5 + Math.sin(angle) * 0.3;
                    } else {
                        x = Math.random();
                        y = Math.random();
                    }
                    memory.pool.set(key, { x, y, r: baseR * n.velocity, alpha: 1, age: 0, note: n, color: baseColor });
                }
            });

            const entities = [];
            memory.pool.forEach((e, key) => {
                if (active.has(key)) {
                    e.r += (baseR * e.note.velocity * 1.5 - e.r) * 0.1;
                    e.alpha = 1;
                } else {
                    e.age++;
                    e.alpha = Math.max(0, 1 - e.age / 20);
                    e.r *= 0.97;
                }
                if (e.alpha <= 0) { memory.pool.delete(key); return; }
                entities.push({ type: 'circle', x: e.x, y: e.y, radius: e.r, color: e.color, alpha: e.alpha, note: e.note });
            });
            return { entities };
        }
    },

    spawnRect: {
        id: 'spawnRect',
        label: 'Spawn Rect',
        category: CATEGORIES.GENERATOR,
        inputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES },
            { id: 'width', label: 'Width', type: PORT_TYPES.NUMBER },
            { id: 'height', label: 'Height', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { width: 30, height: 10, color: '#45A29E' },
        params: [
            { id: 'width', label: 'Width', type: 'number' },
            { id: 'height', label: 'Height', type: 'number' },
            { id: 'color', label: 'Color', type: 'color' }
        ],
        process: (inputs, params, state, memory) => {
            const notes = inputs.notes || [];
            if (!memory.pool) memory.pool = new Map();

            const active = new Set();
            notes.forEach(n => {
                const key = `${n.track}-${n.midi}-${n.time.toFixed(3)}`;
                active.add(key);
                if (!memory.pool.has(key)) {
                    const x = ((n.midi - 20) / 88);
                    const y = 0.3 + Math.random() * 0.4;
                    memory.pool.set(key, { x, y, alpha: 1, age: 0, note: n });
                }
            });

            const w = inputs.width ?? params.width;
            const h = inputs.height ?? params.height;
            const entities = [];
            memory.pool.forEach((e, key) => {
                if (!active.has(key)) { e.age++; e.alpha = Math.max(0, 1 - e.age / 20); }
                else { e.alpha = 1; }
                if (e.alpha <= 0) { memory.pool.delete(key); return; }
                entities.push({ type: 'rect', x: e.x, y: e.y, width: w * e.note.velocity, height: h, color: params.color, alpha: e.alpha, note: e.note });
            });
            return { entities };
        }
    },

    scale: {
        id: 'scale',
        label: 'Scale',
        category: CATEGORIES.TRANSFORM,
        inputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES },
            { id: 'factor', label: 'Factor', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { factor: 2 },
        params: [{ id: 'factor', label: 'Factor', type: 'number' }],
        process: (inputs, params) => ({
            entities: (inputs.entities || []).map(e => ({
                ...e,
                radius: e.radius ? e.radius * (inputs.factor ?? params.factor) : e.radius,
                width: e.width ? e.width * (inputs.factor ?? params.factor) : e.width,
                height: e.height ? e.height * (inputs.factor ?? params.factor) : e.height
            }))
        })
    },

    setColor: {
        id: 'setColor',
        label: 'Set Color',
        category: CATEGORIES.TRANSFORM,
        inputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { mode: 'track' },
        params: [
            { id: 'mode', label: 'Mode', type: 'select', options: ['track', 'pitch', 'velocity', 'fixed'] },
            { id: 'color', label: 'Color', type: 'color' }
        ],
        process: (inputs, params) => {
            const palette = ['#66FCF1', '#45A29E', '#E0A96D', '#DDC3A5', '#F2A900', '#F78888', '#90CCF4', '#C678DD'];
            return {
                entities: (inputs.entities || []).map(e => {
                    let c = e.color;
                    if (params.mode === 'track' && e.note) c = palette[e.note.track % palette.length];
                    else if (params.mode === 'pitch' && e.note) c = `hsl(${(e.note.midi * 3) % 360}, 80%, 60%)`;
                    else if (params.mode === 'velocity' && e.note) c = `hsl(${e.note.velocity * 120}, 85%, 55%)`;
                    else if (params.mode === 'fixed') c = params.color || '#66FCF1';
                    return { ...e, color: c };
                })
            };
        }
    },

    glow: {
        id: 'glow',
        label: 'Glow',
        category: CATEGORIES.TRANSFORM,
        inputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES },
            { id: 'intensity', label: 'Intensity', type: PORT_TYPES.NUMBER }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { intensity: 2 },
        params: [{ id: 'intensity', label: 'Intensity', type: 'number' }],
        process: (inputs, params) => ({
            entities: (inputs.entities || []).map(e => ({
                ...e,
                glow: inputs.intensity ?? params.intensity
            }))
        })
    },

    merge: {
        id: 'merge',
        label: 'Merge',
        category: CATEGORIES.TRANSFORM,
        inputs: [
            { id: 'a', label: 'A', type: PORT_TYPES.ENTITIES },
            { id: 'b', label: 'B', type: PORT_TYPES.ENTITIES }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: {},
        process: (inputs) => ({
            entities: [...(inputs.a || []), ...(inputs.b || [])]
        })
    },

    trackFilter: {
        id: 'trackFilter',
        label: 'Track Filter',
        category: CATEGORIES.SOURCE,
        inputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES }
        ],
        outputs: [
            { id: 'notes', label: 'Notes', type: PORT_TYPES.NOTES },
            { id: 'count', label: 'Count', type: PORT_TYPES.NUMBER }
        ],
        defaults: { track: 1 },
        params: [{ id: 'track', label: 'Track #', type: 'number' }],
        process: (inputs, params) => {
            const filtered = (inputs.notes || []).filter(n => n.track === params.track);
            return { notes: filtered, count: filtered.length };
        }
    },

    pulseSplit: {
        id: 'pulseSplit',
        label: 'Pulse & Split',
        category: CATEGORIES.GENERATOR,
        inputs: [
            { id: 'spawn', label: 'Spawn', type: PORT_TYPES.NOTES },
            { id: 'split', label: 'Split', type: PORT_TYPES.NOTES },
            { id: 'colorMod', label: 'Color Mod', type: PORT_TYPES.NOTES }
        ],
        outputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        defaults: { growRate: 1.5, splitSpeed: 3, maxRadius: 150, baseColor: '#66FCF1' },
        params: [
            { id: 'growRate', label: 'Grow', type: 'number' },
            { id: 'splitSpeed', label: 'Split V', type: 'number' },
            { id: 'maxRadius', label: 'Max R', type: 'number' },
            { id: 'baseColor', label: 'Color', type: 'color' }
        ],
        process: (inputs, params, state, mem) => {
            if (!mem.pulses) mem.pulses = [];
            if (!mem.fragments) mem.fragments = [];
            if (!mem.lastSpawn) mem.lastSpawn = new Set();
            if (!mem.lastSplit) mem.lastSplit = new Set();
            if (!mem.hueShift) mem.hueShift = 0;

            const spawnNotes = inputs.spawn || [];
            const splitNotes = inputs.split || [];
            const colorNotes = inputs.colorMod || [];

            // Hue shift from color mod notes
            if (colorNotes.length > 0) {
                const avgMidi = colorNotes.reduce((s, n) => s + n.midi, 0) / colorNotes.length;
                mem.hueShift = (avgMidi * 4) % 360;
            }

            // Detect new spawn triggers (note-on edge detection)
            const curSpawn = new Set(spawnNotes.map(n => `${n.midi}-${n.time.toFixed(3)}`));
            curSpawn.forEach(key => {
                if (!mem.lastSpawn.has(key)) {
                    mem.pulses.push({ radius: 5, alpha: 1, age: 0 });
                }
            });
            mem.lastSpawn = curSpawn;

            // Detect new split triggers
            const curSplit = new Set(splitNotes.map(n => `${n.midi}-${n.time.toFixed(3)}`));
            let doSplit = false;
            curSplit.forEach(key => {
                if (!mem.lastSplit.has(key)) doSplit = true;
            });
            mem.lastSplit = curSplit;

            // Split largest pulse into 4 fragments
            if (doSplit && mem.pulses.length > 0) {
                // Pick the largest pulse
                let maxIdx = 0;
                mem.pulses.forEach((p, i) => { if (p.radius > mem.pulses[maxIdx].radius) maxIdx = i; });
                const pulse = mem.pulses.splice(maxIdx, 1)[0];
                const dirs = [
                    { dx: 1, dy: 0, arcStart: -Math.PI / 4, arcEnd: Math.PI / 4 },
                    { dx: 0, dy: -1, arcStart: -3 * Math.PI / 4, arcEnd: -Math.PI / 4 },
                    { dx: -1, dy: 0, arcStart: 3 * Math.PI / 4, arcEnd: 5 * Math.PI / 4 },
                    { dx: 0, dy: 1, arcStart: Math.PI / 4, arcEnd: 3 * Math.PI / 4 }
                ];
                dirs.forEach(d => {
                    mem.fragments.push({
                        x: 0.5, y: 0.5,
                        vx: d.dx * params.splitSpeed * 0.005,
                        vy: d.dy * params.splitSpeed * 0.005,
                        radius: pulse.radius,
                        arcStart: d.arcStart,
                        arcEnd: d.arcEnd,
                        alpha: pulse.alpha,
                        age: 0
                    });
                });
            }

            // Grow pulses
            mem.pulses.forEach(p => {
                p.radius += params.growRate;
                if (p.radius > params.maxRadius) p.radius = params.maxRadius;
            });

            // Update fragments
            for (let i = mem.fragments.length - 1; i >= 0; i--) {
                const f = mem.fragments[i];
                f.x += f.vx;
                f.y += f.vy;
                f.age++;
                f.alpha = Math.max(0, 1 - f.age / 60);
                f.radius *= 0.995;
                if (f.alpha <= 0 || f.x < -0.3 || f.x > 1.3 || f.y < -0.3 || f.y > 1.3) {
                    mem.fragments.splice(i, 1);
                }
            }

            // Remove old pulses
            mem.pulses = mem.pulses.filter(p => p.alpha > 0);

            // Build entities
            const entities = [];
            const hue = mem.hueShift;

            mem.pulses.forEach(p => {
                entities.push({
                    type: 'circle', x: 0.5, y: 0.5,
                    radius: p.radius,
                    color: `hsl(${hue}, 80%, 60%)`,
                    alpha: 0.6,
                    glow: 2.5,
                    strokeOnly: true,
                    lineWidth: 2
                });
                // Inner glow core
                entities.push({
                    type: 'circle', x: 0.5, y: 0.5,
                    radius: p.radius * 0.3,
                    color: `hsl(${(hue + 40) % 360}, 90%, 70%)`,
                    alpha: 0.25,
                    glow: 3
                });
            });

            mem.fragments.forEach(f => {
                entities.push({
                    type: 'arc', x: f.x, y: f.y,
                    radius: f.radius,
                    arcStart: f.arcStart,
                    arcEnd: f.arcEnd,
                    color: `hsl(${(hue + f.age * 2) % 360}, 75%, 55%)`,
                    alpha: f.alpha,
                    glow: 1.5,
                    lineWidth: 3
                });
            });

            return { entities };
        }
    },

    render: {
        id: 'render',
        label: 'Render',
        category: CATEGORIES.OUTPUT,
        inputs: [
            { id: 'entities', label: 'Entities', type: PORT_TYPES.ENTITIES }
        ],
        outputs: [],
        defaults: { trail: 0.12 },
        params: [{ id: 'trail', label: 'Trail', type: 'number' }],
        process: (inputs, params) => ({
            _render: { entities: inputs.entities || [], trail: params.trail }
        })
    }
};

export default NODE_TYPES;
