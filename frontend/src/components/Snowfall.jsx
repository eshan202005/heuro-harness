import { useEffect, useRef } from 'react';

// Decoration only: no images or video downloads. The canvas ignores all mouse input.
// Particles drift at different depths and settle when they reach the input's top edge.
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
      flakes = Array.from({ length: width < 640 ? 35 : 76 }, () => createFlake(true));
    };
    const createFlake = (scatter = false) => ({
      x: Math.random() * width, y: scatter ? Math.random() * height : -10,
      radius: .55 + Math.random() * 1.7, speed: 10 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2, alpha: .15 + Math.random() * .48,
    });
    const draw = (time = 0) => {
      const delta = last ? Math.min((time - last) / 1000, .05) : 0;
      last = time;
      context.clearRect(0, 0, width, height);
      const input = document.querySelector('[data-snow-surface]')?.getBoundingClientRect();
      flakes.forEach((flake, i) => {
        if (!motion.matches) {
          const before = flake.y;
          flake.y += flake.speed * delta;
          flake.x += (Math.sin(time / 2200 + flake.phase) * 5 + 2) * delta;
          if (input && flake.x > input.left && flake.x < input.right && before < input.top - 6 && flake.y >= input.top - 6) {
            flakes[i] = createFlake(); return;
          }
          if (flake.y > height || flake.x > width + 8) { flakes[i] = createFlake(); return; }
        }
        context.beginPath();
        context.fillStyle = `rgba(220,240,251,${flake.alpha})`;
        context.shadowBlur = flake.radius > 1.8 ? 5 : 0;
        context.shadowColor = 'rgba(215,240,255,.35)';
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2); context.fill();
      });
      if (!motion.matches && !document.hidden) animation = requestAnimationFrame(draw);
    };
    const restart = () => { cancelAnimationFrame(animation); last = 0; if (!document.hidden) draw(); };
    resize(); draw();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', restart);
    motion.addEventListener('change', restart);
    return () => { cancelAnimationFrame(animation); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', restart); motion.removeEventListener('change', restart); context.clearRect(0, 0, width, height); };
  }, [enabled]);
  return <>
    <canvas ref={canvasRef} className="snowfall" aria-hidden="true" />
    {enabled && <div className="snowbank" aria-hidden="true"><svg viewBox="0 0 1600 90" preserveAspectRatio="none"><defs><linearGradient id="snow-color" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#edf6fb"/><stop offset="1" stopColor="#a9c5d9"/></linearGradient><filter id="snow-grain"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".14"/></feComponentTransfer><feBlend in="SourceGraphic" mode="multiply"/></filter></defs><path d="M0 20 Q45 11 104 31 T230 54 T360 49 T494 63 T660 58 T835 70 T1020 60 T1185 53 T1370 40 T1520 18 T1600 21 V90 H0Z" fill="url(#snow-color)" filter="url(#snow-grain)"/><path d="M0 46 Q120 28 230 67 T430 70 T650 77 T900 74 T1160 66 T1390 56 T1600 38 V90 H0Z" fill="#d0e1ec" opacity=".35"/></svg></div>}
  </>;
}
