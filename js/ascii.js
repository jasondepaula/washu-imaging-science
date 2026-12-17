/* =========================================================
   ASCII renderer
   Draws a vector scene to a tiny offscreen canvas (one pixel per
   character cell), samples each pixel, and re-draws it as a
   coloured monospace glyph. Adds cursor "glitch" + data dissolve.
   ========================================================= */
(function () {
  const RAMP = " .`-:;=+*ox%#@";
  const GLITCH = "!<>-_/\\[]{}=+*^?#%01";

  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // cache of rgb() strings, quantised to 4 bits per channel
  const COLORS = new Array(4096);
  function color(r, g, b) {
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    return COLORS[k] || (COLORS[k] = `rgb(${(r >> 4) * 17},${(g >> 4) * 17},${(b >> 4) * 17})`);
  }

  class AsciiRenderer {
    constructor(canvas, draw, opts = {}) {
      this.c = canvas;
      this.ctx = canvas.getContext("2d");
      this.off = document.createElement("canvas");
      this.o = this.off.getContext("2d", { willReadFrequently: true });
      this.draw = draw;
      this.opts = opts;
      this.state = { intro: 1, data: 0 };
      this.mouse = { x: -1e4, y: -1e4 };
      this.visible = true;
      this.resize();
      let rt;
      addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => this.resize(), 120); });
      const host = opts.host || canvas.parentElement;
      host.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
      });
      host.addEventListener("pointerleave", () => { this.mouse.x = -1e4; });
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = this.c.clientWidth, H = this.c.clientHeight;
      this.W = W; this.H = H; this.dpr = dpr;
      this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr);
      const fs = W < 600 ? 8 : W < 1100 ? 10 : 12;
      const ctx = this.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `500 ${fs}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = "top";
      this.cw = ctx.measureText("M").width || fs * 0.6;
      this.ch = fs * 1.18;
      this.cols = Math.ceil(W / this.cw);
      this.rows = Math.ceil(H / this.ch);
      this.off.width = this.cols; this.off.height = this.rows;
    }

    frame(t) {
      if (!this.visible || !this.W) return;
      const { o, ctx, cols, rows, cw, ch, W, H } = this;
      const s = this.state;

      // draw scene in CSS-pixel space, scaled down to one px per cell
      o.setTransform(cols / W, 0, 0, rows / H, 0, 0);
      this.draw(o, W, H, t, s);
      const d = o.getImageData(0, 0, cols, rows).data;

      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);

      const data = s.data || 0;
      const intro = s.intro == null ? 1 : s.intro;
      const tick = Math.floor(t * 12);
      const mx = this.mouse.x, my = this.mouse.y;
      const R = W < 600 ? 70 : 130;
      const RL = RAMP.length - 1;
      let last = "";

      for (let y = 0; y < rows; y++) {
        const py = y * ch;
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          let r = d[i], g = d[i + 1], b = d[i + 2];
          const L0 = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          const L = L0 < 0.025 ? 0 : Math.min(1, (L0 - 0.02) * 1.75); // levels / contrast stretch
          const px = x * cw;

          let near = 0;
          if (mx > -1e3) {
            const dx = px - mx, dy = (py - my) * 1.1;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < R) near = 1 - dist / R;
          }
          const h = hash(x, y, tick);
          let chr, col;

          // boot-up: cells "develop" in random order
          if (intro < 1 && hash(x, y, 3) > intro) {
            if (h > 0.82) { chr = GLITCH[(h * 997) % GLITCH.length | 0]; col = "#3a3a3a"; }
            else continue;
          }
          // data dissolve: stable per-cell threshold so it spreads organically
          else if (data > 0 && hash(x, y, 11) < data) {
            if (L < 0.06 && h > 0.18 + data * 0.25) continue;
            chr = h < 0.5 ? "0" : "1";
            if (h > 0.97) chr = "ABCDEF0123456789"[(h * 5003) % 16 | 0];
            const k = Math.pow(clamp(L * 1.25), 2.2);
            // WashU red -> white with brightness
            col = color(clamp(186 + 69 * k, 0, 255) | 0, (12 + 230 * k * k) | 0, (47 + 200 * k * k) | 0);
          }
          else {
            let idx = Math.min(RL, (Math.pow(L, 0.62) * (RL + 1)) | 0);
            if (near > 0 && h < near * 0.85) {
              chr = GLITCH[(h * 7919) % GLITCH.length | 0];
              col = near > 0.5 ? "#ff3b5c" : color(255, 120, 140);
            } else {
              if (idx === 0) continue;
              chr = RAMP[idx];
              // boost colour so dim tones stay readable
              const m = Math.max(r, g, b, 1);
              const k = Math.min(4, (95 + 160 * Math.pow(L, 0.6)) / m);
              col = color(Math.min(255, r * k) | 0, Math.min(255, g * k) | 0, Math.min(255, b * k) | 0);
            }
          }
          if (col !== last) { ctx.fillStyle = col; last = col; }
          ctx.fillText(chr, px, py);
        }
      }
    }
  }

  /* ---------------- scene: lens ---------------- */
  function drawLens(g, x, y, r, t, ap, focus) {
    // mount shadow, separates lens from body
    g.fillStyle = "#000"; circle(g, x, y, r * 1.3); g.fill();
    // outer barrel
    let gr = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.18);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.6, "#cfcfcf"); gr.addColorStop(1, "#7a7a7a");
    g.fillStyle = gr; circle(g, x, y, r * 1.18); g.fill();

    // knurled focus ring
    g.fillStyle = "#101010"; circle(g, x, y, r * 1.07); g.fill();
    g.strokeStyle = "#c8c8c8"; g.lineWidth = r * 0.02;
    g.beginPath();
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2 + focus;
      g.moveTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
      g.lineTo(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05);
    }
    g.stroke();

    // inner silver ring
    gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
    gr.addColorStop(0, "#e2e2e2"); gr.addColorStop(0.5, "#6a6a6a"); gr.addColorStop(1, "#2a2a2a");
    g.fillStyle = gr; circle(g, x, y, r * 0.95); g.fill();

    // scale marks
    g.strokeStyle = "#111"; g.lineWidth = r * 0.012; g.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 - focus * 0.5;
      const l = i % 3 === 0 ? 0.86 : 0.895;
      g.moveTo(x + Math.cos(a) * r * l, y + Math.sin(a) * r * l);
      g.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    }
    g.stroke();

    // WashU red ring
    g.strokeStyle = "#BA0C2F"; g.lineWidth = r * 0.03;
    circle(g, x, y, r * 0.835); g.stroke();

    // glass with coating
    gr = g.createRadialGradient(x, y, r * 0.05, x, y, r * 0.8);
    gr.addColorStop(0, "#2a48e0"); gr.addColorStop(0.55, "#140e50"); gr.addColorStop(1, "#000004");
    g.fillStyle = gr; circle(g, x, y, r * 0.8); g.fill();
    gr = g.createRadialGradient(x + r * 0.25, y + r * 0.2, 0, x + r * 0.25, y + r * 0.2, r * 0.6);
    gr.addColorStop(0, "rgba(60,200,170,.55)"); gr.addColorStop(1, "rgba(60,200,170,0)");
    g.fillStyle = gr; circle(g, x, y, r * 0.8); g.fill();

    // aperture blades
    const rb = r * 0.66;
    const ro = rb * (0.1 + 0.9 * ap);
    const n = 7, rot = ap * 1.4 + t * 0.06;
    g.save();
    circle(g, x, y, rb); g.clip();
    g.fillStyle = "#24242c"; g.fillRect(x - rb, y - rb, rb * 2, rb * 2);
    // blade edges
    g.strokeStyle = "#9a9aa8"; g.lineWidth = r * 0.02; g.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const vx = x + Math.cos(a) * ro, vy = y + Math.sin(a) * ro;
      pts.push([vx, vy]);
      const ta = a + Math.PI * 0.62;
      g.moveTo(vx, vy); g.lineTo(vx + Math.cos(ta) * r * 1.2, vy + Math.sin(ta) * r * 1.2);
    }
    g.stroke();
    // opening
    g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
    gr = g.createRadialGradient(x, y, 0, x, y, Math.max(ro, 1));
    gr.addColorStop(0, "#6f86ff"); gr.addColorStop(0.6, "#2b2390"); gr.addColorStop(1, "#0b0920");
    g.fillStyle = gr; g.fill();
    g.restore();

    // highlights
    g.save();
    g.translate(x - r * 0.36, y - r * 0.4); g.rotate(-0.7);
    g.fillStyle = "rgba(255,255,255,.9)";
    g.beginPath(); g.ellipse(0, 0, r * 0.2, r * 0.085, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = "rgba(255,255,255,.65)"; circle(g, x + r * 0.32, y + r * 0.34, r * 0.05); g.fill();
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = r * 0.035;
    g.beginPath(); g.arc(x, y, r * 0.73, Math.PI * 0.05, Math.PI * 0.42); g.stroke();
  }

  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(r, 0.01), 0, Math.PI * 2); }
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  /* ---------------- scene: camera ---------------- */
  function drawCamera(g, W, H, t, s) {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const mob = W < 700;
    const bw = Math.min(W * (mob ? 0.94 : 0.56), H * 1.2);
    const bh = bw * 0.6;
    const cx = W / 2, cy = H / 2 + bh * (mob ? 0.02 : 0.08);
    const lr = bh * 0.4;
    const lx = cx + bw * 0.04, ly = cy + bh * 0.07;
    const zoom = s.zoom || 1, pan = s.pan || 0;
    const top = cy - bh / 2;

    g.save();
    g.translate((W / 2 - lx) * pan, (H / 2 - ly) * pan);
    g.translate(lx, ly); g.scale(zoom, zoom); g.rotate(s.rot || 0); g.translate(-lx, -ly);

    const silver = (y0, y1) => {
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, "#f2f2f2"); gr.addColorStop(1, "#5e5e5e"); return gr;
    };

    // viewfinder hump
    g.beginPath();
    g.moveTo(cx - bw * 0.2, top + 2); g.lineTo(cx - bw * 0.12, top - bh * 0.18);
    g.lineTo(cx + bw * 0.12, top - bh * 0.18); g.lineTo(cx + bw * 0.2, top + 2); g.closePath();
    g.fillStyle = silver(top - bh * 0.18, top); g.fill();
    // hump window
    g.fillStyle = "#0b0b10"; rrect(g, cx - bw * 0.06, top - bh * 0.12, bw * 0.12, bh * 0.07, bh * 0.015); g.fill();

    // shutter button + dial
    g.fillStyle = silver(top - bh * 0.08, top);
    rrect(g, cx + bw * 0.27, top - bh * 0.075, bw * 0.08, bh * 0.08, bh * 0.02); g.fill();
    g.fillStyle = "#BA0C2F"; rrect(g, cx + bw * 0.29, top - bh * 0.1, bw * 0.04, bh * 0.035, bh * 0.012); g.fill();
    g.fillStyle = silver(top - bh * 0.06, top);
    rrect(g, cx - bw * 0.42, top - bh * 0.055, bw * 0.13, bh * 0.06, bh * 0.01); g.fill();

    // body
    rrect(g, cx - bw / 2, top, bw, bh, bh * 0.1);
    let gr = g.createLinearGradient(0, top, 0, top + bh);
    gr.addColorStop(0, "#4a4a4a"); gr.addColorStop(1, "#1e1e1e");
    g.fillStyle = gr; g.fill();

    g.save();
    rrect(g, cx - bw / 2, top, bw, bh, bh * 0.1); g.clip();
    // top plate
    g.fillStyle = silver(top, top + bh * 0.3);
    g.fillRect(cx - bw / 2, top, bw, bh * 0.3);
    // moving light sweep
    const sw = ((t * 0.12) % 1.8 - 0.4) * bw;
    gr = g.createLinearGradient(cx - bw / 2 + sw - bw * 0.15, 0, cx - bw / 2 + sw + bw * 0.15, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(cx - bw / 2, top, bw, bh);
    // leatherette texture
    g.fillStyle = "rgba(255,255,255,.2)";
    const sp = Math.max(6, bh * 0.028);
    for (let yy = top + bh * 0.33; yy < top + bh; yy += sp)
      for (let xx = cx - bw / 2 + ((yy / sp) % 2) * sp * 0.5; xx < cx + bw / 2; xx += sp)
        g.fillRect(xx, yy, sp * 0.35, sp * 0.35);
    // grip
    gr = g.createLinearGradient(cx - bw / 2, 0, cx - bw * 0.36, 0);
    gr.addColorStop(0, "#050505"); gr.addColorStop(1, "#2a2a2a");
    g.fillStyle = gr; g.fillRect(cx - bw / 2, top + bh * 0.3, bw * 0.14, bh * 0.7);
    g.fillStyle = "rgba(255,255,255,.12)";
    for (let i = 0; i < 6; i++) g.fillRect(cx - bw * 0.48 + i * bw * 0.022, top + bh * 0.36, bw * 0.006, bh * 0.58);
    g.restore();

    // body edge highlight
    g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = Math.max(1, bh * 0.006);
    rrect(g, cx - bw / 2, top, bw, bh, bh * 0.1); g.stroke();

    // viewfinder window
    gr = g.createLinearGradient(0, top + bh * 0.07, 0, top + bh * 0.19);
    gr.addColorStop(0, "#2b3560"); gr.addColorStop(1, "#06060c");
    g.fillStyle = gr; rrect(g, cx - bw * 0.43, top + bh * 0.07, bw * 0.14, bh * 0.12, bh * 0.015); g.fill();
    g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(cx - bw * 0.42, top + bh * 0.085, bw * 0.05, bh * 0.012);

    // red badge
    g.fillStyle = "#BA0C2F"; circle(g, cx + bw * 0.38, top + bh * 0.14, bh * 0.045); g.fill();
    g.fillStyle = "rgba(255,255,255,.7)"; circle(g, cx + bw * 0.37, top + bh * 0.125, bh * 0.012); g.fill();

    drawLens(g, lx, ly, lr, t, s.ap || 0, s.focus || 0);
    g.restore();
  }

  /* ---------------- scene: iris (footer) ---------------- */
  function drawIris(g, W, H, t, s) {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const r = Math.min(W, H * 1.4) * 0.36;
    drawLens(g, W / 2, H / 2, r, t, 0.35 + 0.3 * Math.sin(t * 0.5), t * 0.15);
  }

  window.ASCII = { AsciiRenderer, drawCamera, drawIris, clamp };
})();
