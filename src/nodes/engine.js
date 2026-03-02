import NODE_TYPES from './nodeTypes.js';

export class PipelineEngine {
    constructor() {
        this.nodes = new Map();
        this.connections = [];
        this.memory = new Map();
        this.lastRenderOutput = null;
    }

    addNode(typeId, x = 0, y = 0) {
        const type = NODE_TYPES[typeId];
        if (!type) return null;
        const id = `${typeId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const node = {
            id, typeId,
            params: { ...type.defaults },
            x, y
        };
        this.nodes.set(id, node);
        this.memory.set(id, {});
        return node;
    }

    removeNode(nodeId) {
        this.nodes.delete(nodeId);
        this.memory.delete(nodeId);
        this.connections = this.connections.filter(c => c.from !== nodeId && c.to !== nodeId);
    }

    connect(fromId, fromPort, toId, toPort) {
        this.connections = this.connections.filter(c => !(c.to === toId && c.toPort === toPort));
        this.connections.push({ from: fromId, fromPort, to: toId, toPort });
    }

    disconnect(fromId, fromPort, toId, toPort) {
        this.connections = this.connections.filter(c =>
            !(c.from === fromId && c.fromPort === fromPort && c.to === toId && c.toPort === toPort)
        );
    }

    disconnectPort(nodeId, portId, side) {
        this.connections = this.connections.filter(c => {
            if (side === 'output') return !(c.from === nodeId && c.fromPort === portId);
            return !(c.to === nodeId && c.toPort === portId);
        });
    }

    topoSort() {
        const visited = new Set();
        const sorted = [];
        const visiting = new Set();

        const visit = (id) => {
            if (visited.has(id)) return;
            if (visiting.has(id)) return; // cycle
            visiting.add(id);
            this.connections.filter(c => c.to === id).forEach(c => visit(c.from));
            visiting.delete(id);
            visited.add(id);
            sorted.push(id);
        };

        this.nodes.forEach((_, id) => visit(id));
        return sorted;
    }

    evaluate(state) {
        const order = this.topoSort();
        const outputs = new Map();
        this.lastRenderOutput = null;

        for (const nodeId of order) {
            const node = this.nodes.get(nodeId);
            if (!node) continue;
            const type = NODE_TYPES[node.typeId];
            if (!type) continue;

            const inputs = {};
            this.connections.filter(c => c.to === nodeId).forEach(c => {
                const srcOut = outputs.get(c.from);
                if (srcOut && srcOut[c.fromPort] !== undefined) {
                    inputs[c.toPort] = srcOut[c.fromPort];
                }
            });

            const mem = this.memory.get(nodeId) || {};
            const result = type.process(inputs, node.params, state, mem);
            outputs.set(nodeId, result);

            if (result._render) {
                this.lastRenderOutput = result._render;
            }
        }

        return this.lastRenderOutput;
    }

    clearMemory() {
        this.memory.forEach((_, k) => this.memory.set(k, {}));
    }

    serialize() {
        return {
            nodes: Array.from(this.nodes.entries()),
            connections: [...this.connections]
        };
    }

    getNodeType(nodeId) {
        const node = this.nodes.get(nodeId);
        return node ? NODE_TYPES[node.typeId] : null;
    }
}
