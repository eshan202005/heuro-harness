import { useEffect, useRef } from 'react';
import { Wind } from 'lucide-react';
import { makeSnowTexture, paintSnow, snowNoise } from './snowTerrain';

// A small height field makes the snow accumulate and lets pointer strokes carve it.
export default function SnowPile() {
  const canvasRef = useRef(null);
  const clearRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const surface = canvas.closest('[data-snow-surface]');
    const texture = makeSnowTexture(context);
    let width = 1, height = 1, depths = [], driftLimits = [], particles = [];
    let frameId = 0, lastTime = 0, dragging = false, previous = null;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width; height = bounds.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const old = depths;
      const count = Math.max(20, Math.ceil(width / 4));
      driftLimits = Array.from({ length: count }, (_, i) => {
        const position = i / (count - 1);
        const hills = snowNoise(position * 13 + 5) ** 2;
        const lumps = snowNoise(position * 49 + 40);
        const crust = snowNoise(position * 167 + 120);
        return 5 + 36 * hills + 6 * lumps + 4 * crust;
      });
      depths = driftLimits.map((limit, i) => {
        const oldIndex = Math.round(i / (count - 1) * (old.length - 1));
        return old.length ? Math.min(old[oldIndex], limit) : limit * .64;
      });
    }

    function scatter(x, y, direction = 0, count = 5) {
      if (motion.matches) return;
      for (let i = 0; i < count; i++) particles.push({
        x, y, vx: direction * 1.6 + (Math.random() - .5) * 105,
        vy: -30 - Math.random() * 100, life: .65 + Math.random() * .6,
        radius: .5 + Math.random() * 1.6,
      });
      particles = particles.slice(-160);
    }

    function draw(time) {
      frameId = 0;
      const delta = lastTime ? Math.min((time - lastTime) / 1000, .05) : 0;
      lastTime = time;
      const baseline = height - 3;
      if (!motion.matches) {
        depths = depths.map((depth, i) => {
          const limit = driftLimits[i];
          const settling = ((depths[i - 1] ?? depth) + (depths[i + 1] ?? depth)) / 2 - depth;
          const refill = (limit - depth) * (.013 + limit * .00055);
          return Math.max(0, Math.min(limit, depth + delta * (refill + settling * .055)));
        });
      }
      context.clearRect(0, 0, width, height);
      paintSnow(context, depths, width, baseline, texture);
      particles = particles.filter(particle => particle.life > 0 && particle.y < height + 20);
      particles.forEach(particle => {
        if (!motion.matches) {
          particle.x += particle.vx * delta; particle.y += particle.vy * delta;
          particle.vy += 230 * delta; particle.life -= delta;
        }
        context.fillStyle = `rgba(241,249,255,${Math.min(.8, particle.life)})`;
        context.beginPath(); context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2); context.fill();
      });
      if (!motion.matches && !document.hidden) frameId = requestAnimationFrame(draw);
    }

    function repaintStatic() { if (motion.matches) draw(performance.now()); }
    function brush(x, y, direction) {
      const baseline = height - 3;
      depths = depths.map((depth, i) => {
        const distance = Math.abs(i / (depths.length - 1) * width - x);
        if (distance > 34 || y < baseline - depth - 10) return depth;
        const removed = depth * (1 - distance / 34) * .94;
        if (removed > 1.5 && i % 3 === 0) scatter(i / (depths.length - 1) * width, baseline - depth, direction, 2);
        return Math.max(.15, depth - removed);
      });
    }
    function point(event) {
      const bounds = canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }
    function pointerDown(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault(); dragging = true; previous = point(event);
      canvas.setPointerCapture(event.pointerId); canvas.style.cursor = 'grabbing';
      brush(previous.x, previous.y, 0); repaintStatic();
    }
    function pointerMove(event) {
      if (!dragging) return;
      event.preventDefault();
      const next = point(event);
      const dx = next.x - previous.x, dy = next.y - previous.y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 7));
      for (let i = 1; i <= steps; i++) brush(previous.x + dx * i / steps, previous.y + dy * i / steps, Math.max(-70, Math.min(70, dx)));
      previous = next; repaintStatic();
    }
    function pointerUp() { dragging = false; previous = null; canvas.style.cursor = 'grab'; }
    function landed(event) {
      if (motion.matches) return;
      const x = event.detail.clientX - canvas.getBoundingClientRect().left;
      if (x < 0 || x > width) return;
      const index = Math.round(x / width * (depths.length - 1));
      for (let offset = -3; offset <= 3; offset++) {
        const i = index + offset;
        if (i >= 0 && i < depths.length) depths[i] = Math.min(driftLimits[i], depths[i] + event.detail.radius * .33 * Math.exp(-offset * offset / 4));
      }
    }
    clearRef.current = () => {
      depths.forEach((depth, i) => { if (i % 5 === 0) scatter(i / (depths.length - 1) * width, height - 4 - depth, 0, 3); });
      depths.fill(.15); repaintStatic();
    };
    function restart() {
      cancelAnimationFrame(frameId); lastTime = 0;
      if (motion.matches) particles = [];
      if (!document.hidden) draw(performance.now());
    }
    resize(); restart();
    // The falling layer samples the snow height at the flake's horizontal position.
    surface.snowDepthAt = position => depths[Math.round(position * (depths.length - 1))] ?? 0;
    const observer = new ResizeObserver(() => { resize(); repaintStatic(); });
    observer.observe(canvas);
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', pointerUp);
    canvas.addEventListener('lostpointercapture', pointerUp);
    window.addEventListener('heuro:snow-land', landed);
    document.addEventListener('visibilitychange', restart);
    motion.addEventListener('change', restart);
    return () => {
      cancelAnimationFrame(frameId); observer.disconnect(); clearRef.current = null;
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointercancel', pointerUp);
      canvas.removeEventListener('lostpointercapture', pointerUp);
      window.removeEventListener('heuro:snow-land', landed);
      document.removeEventListener('visibilitychange', restart);
      motion.removeEventListener('change', restart);
      delete surface.snowDepthAt;
    };
  }, []);

  return <div className="snow-pile">
    <canvas ref={canvasRef} className="snow-pile-canvas" aria-hidden="true" />
    <span className="snow-instruction">Drag or swipe to brush away snow.</span>
    <button className="snow-brush-control" type="button" onClick={() => clearRef.current?.()} aria-label="Clear snow from input" title="Clear the snow, or drag across it"><Wind size={13}/><span>Brush snow</span></button>
  </div>;
}
