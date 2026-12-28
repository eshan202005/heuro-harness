import { useEffect, useRef } from 'react';
import Snowbank from './Snowbank';

// Layered flakes drift with the wind. Landing flakes add to the interactive input pile.
export default function Snowfall({ enabled }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const context = canvas.getContext('2d');
    if (!context) return;
    let width = 0, height = 0, flakes = [], animation, last = 0;
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * ratio; canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = Array.from({ length: width < 640 ? 72 : 185 }, () => createFlake(true));
    };
    const createFlake = (scatter = false) => {
      const size = Math.random();
      const crystal = size > .81;
      const glow = Math.random() < .055;
      return {
        x: Math.random() * width, y: scatter ? Math.random() * height : -12,
        radius: crystal ? 2.5 + Math.random() * 2.2 : .4 + size ** 2 * 1.9,
        speed: 11 + size * 23 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2, alpha: .2 + Math.random() * .58,
        crystal, glow,
      };
    };

    function drawFlake(flake, time) {
      context.save();
      context.translate(flake.x, flake.y);
      const alpha = flake.glow ? flake.alpha * (.7 + .25 * Math.sin(time / 1200 + flake.phase)) : flake.alpha;
      if (flake.glow) {
        const radius = flake.radius * 3.5;
        const halo = context.createRadialGradient(0, 0, 0, 0, 0, radius);
        halo.addColorStop(0, `rgba(176,228,255,${alpha * .45})`);
        halo.addColorStop(1, 'rgba(176,228,255,0)');
        context.fillStyle = halo;
        context.fillRect(-radius, -radius, radius * 2, radius * 2);
      }

      context.rotate(flake.phase + time * .00022);
      context.beginPath();
      context.fillStyle = `rgba(233,246,255,${alpha})`;
      if (flake.crystal) {
        const r = flake.radius;
        for (let arm = 0; arm < 6; arm++) {
          context.moveTo(0, 0); context.lineTo(0, -r);
          context.moveTo(-r * .27, -r * .72); context.lineTo(0, -r * .48);
          context.lineTo(r * .27, -r * .72);
          context.rotate(Math.PI / 3);
        }
        context.lineWidth = .67;
        context.lineCap = 'round';
        context.strokeStyle = context.fillStyle;
        context.stroke();
      } else {
        context.ellipse(0, 0, flake.radius, flake.radius * .8, 0, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    const draw = (time = 0) => {
      const delta = last ? Math.min((time - last) / 1000, .05) : 0;
      last = time;
      context.clearRect(0, 0, width, height);
      const surface = document.querySelector('[data-snow-surface]');
      const input = surface?.getBoundingClientRect();
      flakes.forEach((flake, i) => {
        if (!motion.matches) {
          const before = flake.y;
          flake.y += flake.speed * delta;
          flake.x += (Math.sin(time / 2700 + flake.phase) * 9 + Math.sin(time / 11000) * 8 + 3) * delta;
          const overInput = input && flake.x >= input.left && flake.x <= input.right;
          const snowTop = overInput
            ? input.top + 1 - (surface.snowDepthAt?.((flake.x - input.left) / input.width) ?? 0)
            : Infinity;
          if (before + flake.radius < snowTop && flake.y + flake.radius >= snowTop) {
            window.dispatchEvent(new CustomEvent('heuro:snow-land', { detail: { clientX: flake.x, radius: flake.radius } }));
            flakes[i] = createFlake(); return;
          }
          if (flake.y > height || flake.x > width + 8 || flake.x < -8) { flakes[i] = createFlake(); return; }
        }
        drawFlake(flake, time);
      });
      if (!motion.matches && !document.hidden) animation = requestAnimationFrame(draw);
    };
    const restart = () => { cancelAnimationFrame(animation); last = 0; if (!document.hidden) draw(); };
    resize(); draw();
    const onResize = () => { resize(); if (motion.matches) draw(); };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', restart);
    motion.addEventListener('change', restart);
    return () => { cancelAnimationFrame(animation); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', restart); motion.removeEventListener('change', restart); context.clearRect(0, 0, width, height); };
  }, [enabled]);
  return <>
    <canvas ref={canvasRef} className="snowfall" aria-hidden="true" />
    {enabled && <Snowbank/>}
  </>;
}
