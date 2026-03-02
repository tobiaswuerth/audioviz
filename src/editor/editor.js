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
                if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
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
    }

    updateTransform() {
        this.nodeLayer.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.zoom})`;
        this.svg.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.zoom})`;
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
