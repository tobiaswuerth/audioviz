import NODE_TYPES, { CATEGORIES } from '../nodes/nodeTypes.js';

export class PipelineEditor {
    constructor(container, engine) {
        this.container = container;
        this.engine = engine;
        this.offsetX = 0;
        this.offsetY = 0;
        this.zoom = 1;
        this.dragging = null;
        this.wiring = null;
        this.panning = false;
        this.panStart = null;

        this.build();
        this.bindEvents();
    }

    build() {
        this.container.innerHTML = '';
        this.container.classList.add('pipeline-editor');

        // Toolbox
        this.toolbox = document.createElement('div');
        this.toolbox.className = 'pe-toolbox';
        const title = document.createElement('div');
        title.className = 'pe-toolbox-title';
        title.textContent = 'Nodes';
        this.toolbox.appendChild(title);

        Object.values(CATEGORIES).forEach(cat => {
            const group = document.createElement('div');
            group.className = 'pe-toolbox-group';
            const header = document.createElement('div');
            header.className = 'pe-toolbox-cat';
            header.style.borderLeftColor = cat.color;
            header.textContent = cat.label;
            group.appendChild(header);

            Object.values(NODE_TYPES).filter(t => t.category.id === cat.id).forEach(type => {
                const item = document.createElement('div');
                item.className = 'pe-toolbox-item';
                item.textContent = type.label;
                item.dataset.typeId = type.id;
                item.draggable = true;
                item.addEventListener('dragstart', e => {
                    e.dataTransfer.setData('nodeTypeId', type.id);
                    e.dataTransfer.effectAllowed = 'copy';
                });
                group.appendChild(item);
            });
            this.toolbox.appendChild(group);
        });
        this.container.appendChild(this.toolbox);

        // Canvas area
        this.canvasArea = document.createElement('div');
        this.canvasArea.className = 'pe-canvas';
        this.container.appendChild(this.canvasArea);

        // Grid canvas (behind everything)
        this.gridCanvas = document.createElement('canvas');
        this.gridCanvas.className = 'pe-grid';
        this.canvasArea.appendChild(this.gridCanvas);
        this._resizeGrid();
        new ResizeObserver(() => this._resizeGrid()).observe(this.canvasArea);

        // SVG for wires
        this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        this.svg.classList.add('pe-wires');
        this.canvasArea.appendChild(this.svg);

        // Node layer
        this.nodeLayer = document.createElement('div');
        this.nodeLayer.className = 'pe-node-layer';
        this.canvasArea.appendChild(this.nodeLayer);

        // Temp wire
        this.tempWire = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        this.tempWire.classList.add('pe-wire', 'pe-wire-temp');
        this.tempWire.style.display = 'none';
        this.svg.appendChild(this.tempWire);

        // Auto-align button
        const alignBtn = document.createElement('button');
        alignBtn.className = 'pe-auto-align';
        alignBtn.textContent = '⬡ Auto Align';
        alignBtn.addEventListener('click', () => this.autoAlign());
        this.canvasArea.appendChild(alignBtn);
    }

    bindEvents() {
        // Drop from toolbox
        this.canvasArea.addEventListener('dragover', e => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });
        this.canvasArea.addEventListener('drop', e => {
            e.preventDefault();
            const typeId = e.dataTransfer.getData('nodeTypeId');
            if (!typeId) return;
            const rect = this.canvasArea.getBoundingClientRect();
            const x = (e.clientX - rect.left - this.offsetX) / this.zoom;
            const y = (e.clientY - rect.top - this.offsetY) / this.zoom;
            const node = this.engine.addNode(typeId, x, y);
            if (node) this.renderNode(node);
        });

        // Pan
        this.canvasArea.addEventListener('mousedown', e => {
            if (e.target === this.canvasArea || e.target === this.nodeLayer || e.target === this.svg) {
                if (e.button === 0 || e.button === 1) {
                    this.panning = true;
                    this.panStart = { x: e.clientX - this.offsetX, y: e.clientY - this.offsetY };
                    e.preventDefault();
                }
            }
        });
        window.addEventListener('mousemove', e => {
            if (this.panning && this.panStart) {
                this.offsetX = e.clientX - this.panStart.x;
                this.offsetY = e.clientY - this.panStart.y;
                this.updateTransform();
            }
            if (this.dragging) {
                const rect = this.canvasArea.getBoundingClientRect();
                const x = (e.clientX - rect.left - this.offsetX) / this.zoom - this.dragging.dx;
                const y = (e.clientY - rect.top - this.offsetY) / this.zoom - this.dragging.dy;
                this.dragging.node.x = x;
                this.dragging.node.y = y;
                this.dragging.el.style.transform = `translate(${x}px, ${y}px)`;
                this.updateWires();
            }
            if (this.wiring) {
                const rect = this.canvasArea.getBoundingClientRect();
                const mx = (e.clientX - rect.left - this.offsetX) / this.zoom;
                const my = (e.clientY - rect.top - this.offsetY) / this.zoom;
                this.drawTempWire(this.wiring.x, this.wiring.y, mx, my);
            }
        });
        window.addEventListener('mouseup', () => {
            this.panning = false;
            this.panStart = null;
            this.dragging = null;
            if (this.wiring) {
                this.wiring = null;
                this.tempWire.style.display = 'none';
            }
        });

        // Scroll-to-zoom (zoom toward cursor)
        this.canvasArea.addEventListener('wheel', e => {
            e.preventDefault();
            const rect = this.canvasArea.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;

            const oldZoom = this.zoom;
            const delta = e.deltaY > 0 ? 0.9 : 1.1;
            this.zoom = Math.max(0.2, Math.min(3, this.zoom * delta));

            // Adjust offset so zoom centers on cursor position
            this.offsetX = mx - (mx - this.offsetX) * (this.zoom / oldZoom);
            this.offsetY = my - (my - this.offsetY) * (this.zoom / oldZoom);

            this.updateTransform();
        }, { passive: false });
    }

    updateTransform() {
        this.nodeLayer.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.zoom})`;
        this.svg.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.zoom})`;
        this._drawGrid();
    }

    renderNode(node) {
        const type = NODE_TYPES[node.typeId];
        if (!type) return;

        const el = document.createElement('div');
        el.className = 'pe-node';
        el.dataset.nodeId = node.id;
        el.style.transform = `translate(${node.x}px, ${node.y}px)`;

        // Header
        const header = document.createElement('div');
        header.className = 'pe-node-header';
        header.style.background = type.category.color;
        header.textContent = type.label;

        // Delete button
        const del = document.createElement('span');
        del.className = 'pe-node-delete';
        del.textContent = '×';
        del.addEventListener('click', e => {
            e.stopPropagation();
            this.engine.removeNode(node.id);
            el.remove();
            this.updateWires();
        });
        header.appendChild(del);
        el.appendChild(header);

        // Drag from header
        header.addEventListener('mousedown', e => {
            if (e.target === del) return;
            e.stopPropagation();
            const rect = this.canvasArea.getBoundingClientRect();
            const mx = (e.clientX - rect.left - this.offsetX) / this.zoom;
            const my = (e.clientY - rect.top - this.offsetY) / this.zoom;
            this.dragging = { node, el, dx: mx - node.x, dy: my - node.y };
        });

        // Body
        const body = document.createElement('div');
        body.className = 'pe-node-body';

        // Ports
        const portsRow = document.createElement('div');
        portsRow.className = 'pe-ports-row';

        const inputsCol = document.createElement('div');
        inputsCol.className = 'pe-ports-col pe-inputs';
        type.inputs.forEach(p => {
            inputsCol.appendChild(this.createPort(node, p, 'input'));
        });

        const outputsCol = document.createElement('div');
        outputsCol.className = 'pe-ports-col pe-outputs';
        type.outputs.forEach(p => {
            outputsCol.appendChild(this.createPort(node, p, 'output'));
        });

        portsRow.appendChild(inputsCol);
        portsRow.appendChild(outputsCol);
        body.appendChild(portsRow);

        // Params
        if (type.params) {
            const paramsDiv = document.createElement('div');
            paramsDiv.className = 'pe-params';
            type.params.forEach(pd => {
                const row = document.createElement('div');
                row.className = 'pe-param-row';
                const label = document.createElement('label');
                label.textContent = pd.label;
                row.appendChild(label);

                let input;
                if (pd.type === 'select') {
                    input = document.createElement('select');
                    pd.options.forEach(o => {
                        const opt = document.createElement('option');
                        opt.value = o;
                        opt.textContent = o;
                        if (node.params[pd.id] === o) opt.selected = true;
                        input.appendChild(opt);
                    });
                    input.addEventListener('change', () => { node.params[pd.id] = input.value; });
                } else if (pd.type === 'color') {
                    input = document.createElement('input');
                    input.type = 'color';
                    input.value = node.params[pd.id] || '#66FCF1';
                    input.addEventListener('input', () => { node.params[pd.id] = input.value; });
                } else {
                    input = document.createElement('input');
                    input.type = 'number';
                    input.value = node.params[pd.id] ?? 0;
                    input.step = 'any';
                    input.addEventListener('input', () => { node.params[pd.id] = parseFloat(input.value) || 0; });
                }
                input.className = 'pe-param-input';
                row.appendChild(input);
                paramsDiv.appendChild(row);
            });
            body.appendChild(paramsDiv);
        }

        el.appendChild(body);
        this.nodeLayer.appendChild(el);
    }

    createPort(node, portDef, side) {
        const port = document.createElement('div');
        port.className = `pe-port pe-port-${side}`;

        const dot = document.createElement('span');
        dot.className = 'pe-port-dot';
        dot.dataset.nodeId = node.id;
        dot.dataset.portId = portDef.id;
        dot.dataset.side = side;

        const label = document.createElement('span');
        label.className = 'pe-port-label';
        label.textContent = portDef.label;

        if (side === 'output') {
            dot.addEventListener('mousedown', e => {
                e.stopPropagation();
                const pos = this.getPortPos(dot);
                this.wiring = { fromNode: node.id, fromPort: portDef.id, x: pos.x, y: pos.y };
                this.tempWire.style.display = '';
            });
        } else {
            dot.addEventListener('mouseup', e => {
                e.stopPropagation();
                if (this.wiring) {
                    this.engine.connect(this.wiring.fromNode, this.wiring.fromPort, node.id, portDef.id);
                    this.wiring = null;
                    this.tempWire.style.display = 'none';
                    this.updateWires();
                }
            });
            dot.addEventListener('contextmenu', e => {
                e.preventDefault();
                this.engine.disconnectPort(node.id, portDef.id, 'input');
                this.updateWires();
            });
        }

        if (side === 'input') {
            port.appendChild(dot);
            port.appendChild(label);
        } else {
            port.appendChild(label);
            port.appendChild(dot);
        }
        return port;
    }

    getPortPos(dotEl) {
        const canvasRect = this.canvasArea.getBoundingClientRect();
        const r = dotEl.getBoundingClientRect();
        return {
            x: (r.left + r.width / 2 - canvasRect.left - this.offsetX) / this.zoom,
            y: (r.top + r.height / 2 - canvasRect.top - this.offsetY) / this.zoom
        };
    }

    updateWires() {
        this.svg.querySelectorAll('.pe-wire:not(.pe-wire-temp)').forEach(w => w.remove());
        this.engine.connections.forEach(c => {
            const fromDot = this.nodeLayer.querySelector(`[data-node-id="${c.from}"][data-port-id="${c.fromPort}"][data-side="output"]`);
            const toDot = this.nodeLayer.querySelector(`[data-node-id="${c.to}"][data-port-id="${c.toPort}"][data-side="input"]`);
            if (!fromDot || !toDot) return;
            const from = this.getPortPos(fromDot);
            const to = this.getPortPos(toDot);
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.classList.add('pe-wire');
            const dx = Math.abs(to.x - from.x) * 0.5;
            path.setAttribute('d', `M${from.x},${from.y} C${from.x + dx},${from.y} ${to.x - dx},${to.y} ${to.x},${to.y}`);
            path.addEventListener('contextmenu', e => {
                e.preventDefault();
                this.engine.disconnect(c.from, c.fromPort, c.to, c.toPort);
                this.updateWires();
            });
            this.svg.insertBefore(path, this.tempWire);
        });
    }

    drawTempWire(x1, y1, x2, y2) {
        const dx = Math.abs(x2 - x1) * 0.5;
        this.tempWire.setAttribute('d', `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`);
    }

    autoAlign() {
        const NODE_W = 190;   // node width + margin
        const NODE_H_EST = 120; // estimated node height
        const GAP_X = 60;
        const GAP_Y = 25;
        const PAD = 40;

        const ids = [...this.engine.nodes.keys()];
        if (ids.length === 0) return;

        // Build adjacency: who feeds into whom
        const inEdges = new Map();  // nodeId → Set of source nodeIds
        const outEdges = new Map(); // nodeId → Set of target nodeIds
        ids.forEach(id => { inEdges.set(id, new Set()); outEdges.set(id, new Set()); });
        this.engine.connections.forEach(c => {
            if (inEdges.has(c.to) && outEdges.has(c.from)) {
                inEdges.get(c.to).add(c.from);
                outEdges.get(c.from).add(c.to);
            }
        });

        // Assign layers via longest path from roots (BFS-topo)
        const layer = new Map();
        // Start: nodes with no inputs get layer 0
        const queue = [];
        ids.forEach(id => {
            if (inEdges.get(id).size === 0) {
                layer.set(id, 0);
                queue.push(id);
            }
        });
        // BFS forward pass
        while (queue.length > 0) {
            const cur = queue.shift();
            const curLayer = layer.get(cur);
            outEdges.get(cur).forEach(child => {
                const newL = curLayer + 1;
                if (!layer.has(child) || layer.get(child) < newL) {
                    layer.set(child, newL);
                }
                // Push if all parents are layered
                const allParentsLayered = [...inEdges.get(child)].every(p => layer.has(p));
                if (allParentsLayered && !queue.includes(child)) {
                    queue.push(child);
                }
            });
        }
        // Handle any un-layered nodes (cycles or disconnected)
        ids.forEach(id => { if (!layer.has(id)) layer.set(id, 0); });

        // Group nodes by layer
        const layers = new Map(); // layerIndex → [nodeId]
        layer.forEach((l, id) => {
            if (!layers.has(l)) layers.set(l, []);
            layers.get(l).push(id);
        });

        // Order within layers by median of connected parents' positions
        const pos = new Map(); // nodeId → {col, row}
        const sortedLayerIndices = [...layers.keys()].sort((a, b) => a - b);
        sortedLayerIndices.forEach(li => {
            const nodesInLayer = layers.get(li);
            // Compute median position of parents for ordering
            nodesInLayer.sort((a, b) => {
                const mediansA = [...inEdges.get(a)].map(p => pos.has(p) ? pos.get(p).row : 0);
                const mediansB = [...inEdges.get(b)].map(p => pos.has(p) ? pos.get(p).row : 0);
                const medA = mediansA.length > 0 ? mediansA.sort((x, y) => x - y)[Math.floor(mediansA.length / 2)] : 0;
                const medB = mediansB.length > 0 ? mediansB.sort((x, y) => x - y)[Math.floor(mediansB.length / 2)] : 0;
                return medA - medB;
            });
            nodesInLayer.forEach((id, row) => {
                pos.set(id, { col: li, row });
            });
        });

        // Render first so we can measure actual node heights
        this.rebuildFromEngine();

        // Measure actual DOM heights per node
        const heights = new Map();
        this.nodeLayer.querySelectorAll('.pe-node').forEach(el => {
            heights.set(el.dataset.nodeId, el.offsetHeight);
        });

        // Assign pixel positions using actual heights per column
        sortedLayerIndices.forEach(li => {
            const nodesInLayer = layers.get(li);
            let curY = PAD;
            nodesInLayer.forEach(id => {
                const node = this.engine.nodes.get(id);
                if (!node) return;
                node.x = PAD + li * (NODE_W + GAP_X);
                node.y = curY;
                curY += (heights.get(id) || 100) + GAP_Y;
            });
        });

        // Re-render with correct positions
        this.rebuildFromEngine();

        // Reset pan/zoom to fit
        this.offsetX = 0;
        this.offsetY = 0;
        this.zoom = 1;
        this.updateTransform();
    }

    _resizeGrid() {
        const c = this.gridCanvas;
        c.width = this.canvasArea.clientWidth;
        c.height = this.canvasArea.clientHeight;
        this._drawGrid();
    }

    _drawGrid() {
        const c = this.gridCanvas;
        const ctx = c.getContext('2d');
        const W = c.width, H = c.height;
        ctx.clearRect(0, 0, W, H);

        const step = 30 * this.zoom;
        if (step < 5) return; // too zoomed out to draw

        const ox = ((this.offsetX % step) + step) % step;
        const oy = ((this.offsetY % step) + step) % step;

        ctx.strokeStyle = 'rgba(102, 252, 241, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = ox; x < W; x += step) {
            ctx.moveTo(Math.round(x) + 0.5, 0);
            ctx.lineTo(Math.round(x) + 0.5, H);
        }
        for (let y = oy; y < H; y += step) {
            ctx.moveTo(0, Math.round(y) + 0.5);
            ctx.lineTo(W, Math.round(y) + 0.5);
        }
        ctx.stroke();
    }

    clear() {
        this.nodeLayer.innerHTML = '';
        this.svg.querySelectorAll('.pe-wire:not(.pe-wire-temp)').forEach(w => w.remove());
    }

    rebuildFromEngine() {
        this.clear();
        this.engine.nodes.forEach(node => this.renderNode(node));
        this.updateWires();
    }
}
