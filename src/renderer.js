export class EntityRenderer {
    constructor(container) {
        this.container = container;
        this.canvas = null;
        this.init();
    }

    init() {
        this.canvas = document.createElement('canvas');
        this.canvas.style.cssText = 'width:100%;height:100%;display:block;';
        this.container.appendChild(this.canvas);
        this.resize();
        new ResizeObserver(() => this.resize()).observe(this.container);
    }

    resize() {
        this.canvas.width = this.container.clientWidth;
        this.canvas.height = this.container.clientHeight;
    }

    render(data) {
        if (!data) return;
        const { entities, trail } = data;
        const ctx = this.canvas.getContext('2d');
        const W = this.canvas.width;
        const H = this.canvas.height;

        ctx.fillStyle = `rgba(5,6,8,${trail || 0.15})`;
        ctx.fillRect(0, 0, W, H);
        if (!entities) return;

        for (const e of entities) {
            const x = e.x * W;
            const y = e.y * H;
            ctx.globalAlpha = e.alpha ?? 1;

            // Glow layer
            if (e.glow && e.glow > 0) {
                const gr = Math.max(0.1, (e.radius || Math.max(e.width || 10, e.height || 10) * 0.5) * e.glow);
                const savedAlpha = ctx.globalAlpha;
                ctx.globalAlpha = (e.alpha ?? 1) * 0.6;
                const grad = ctx.createRadialGradient(x, y, 0, x, y, gr);
                grad.addColorStop(0, e.color || '#66FCF1');
                grad.addColorStop(1, 'transparent');
                ctx.beginPath();
                ctx.arc(x, y, gr, 0, Math.PI * 2);
                ctx.fillStyle = grad;
                ctx.fill();
                ctx.globalAlpha = savedAlpha;
            }

            ctx.fillStyle = e.color || '#66FCF1';
            ctx.strokeStyle = e.color || '#66FCF1';
            ctx.lineWidth = e.lineWidth || 2;

            if (e.type === 'arc') {
                ctx.beginPath();
                ctx.arc(x, y, Math.max(0.1, e.radius || 10), e.arcStart || 0, e.arcEnd || Math.PI * 2);
                ctx.stroke();
            } else if (e.type === 'circle') {
                ctx.beginPath();
                ctx.arc(x, y, Math.max(0.1, e.radius || 10), 0, Math.PI * 2);
                if (e.strokeOnly) {
                    ctx.stroke();
                } else {
                    ctx.fill();
                }
            } else if (e.type === 'rect') {
                const w = e.width || 20;
                const h = e.height || 10;
                ctx.fillRect(x - w / 2, y - h / 2, w, h);
            }
        }
        ctx.globalAlpha = 1;
    }

    clear() {
        if (!this.canvas) return;
        this.canvas.getContext('2d').clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
}
