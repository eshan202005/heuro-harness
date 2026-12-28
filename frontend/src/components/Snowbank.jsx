import { useEffect, useRef } from 'react';
import { makeSnowTexture, paintSnow, snowNoise } from './snowTerrain';

// The peaks are lower in the center so there's a clear valley beneath the input.
function drawMountains(context, width, height) {
  const peaks = [[.01, .85], [.13, .63], [.29, .77], [.38, .51], [.52, .42],
    [.66, .57], [.74, .77], [.88, .63], [1, .88]];
  const span = Math.min(width * .19, height * 2.3);

  for (const [position, size] of peaks) {
    context.save();
    context.translate(position * width, height);
    context.scale(span, -height * size);
    const shadow = context.createLinearGradient(0, 1, 0, .1);
    shadow.addColorStop(0, '#334966');
    shadow.addColorStop(1, '#192e4b');
    context.fillStyle = shadow;
    context.fill(new Path2D('M-1.5 0 L-.66 .49 -.5 .53 -.3 .74 -.22 .76 0 1 .14 .89 .2 .79 .35 .69 .46 .54 .65 .46 1.5 0Z'));
    context.fillStyle = '#7793b424';
    context.fill(new Path2D('M0 1 L.14 .89 .2 .79 .35 .69 .46 .54 .65 .46 1.5 0 .3 0 .15 .56 .09 .59Z'));
    context.fillStyle = '#a4c1de38';
    context.fill(new Path2D('M-.46 .57 L-.3 .74 -.22 .76 0 1 .14 .89 .2 .79 .35 .69 .46 .54 .24 .7 .25 .61 .11 .79 .09 .72 0 .96 -.09 .75 -.08 .83 -.29 .65 -.24 .73Z'));
    context.restore();
  }
}

function drawSnowman(context, x, y, scale, texture) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);

  function snowball(x, y, radius) {
    const light = context.createRadialGradient(x - radius * .34, y - radius * .52, 1, x, y, radius);
    light.addColorStop(0, '#fdfefe');
    light.addColorStop(.58, '#e2eff7');
    light.addColorStop(1, '#7b9bb4');
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = light;
    context.fill();
    if (texture) {
      context.save();
      context.clip();
      context.fillStyle = texture;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      context.restore();
    }
  }

  context.strokeStyle = '#a48968';
  context.lineWidth = 2.6;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(-21, -36); context.lineTo(-39, -49); context.lineTo(-45, -55);
  context.moveTo(-39, -49); context.lineTo(-42, -59);
  context.moveTo(20, -34); context.lineTo(39, -51); context.lineTo(47, -53);
  context.moveTo(39, -51); context.lineTo(41, -60);
  context.stroke();

  snowball(0, -16, 28);
  snowball(-2, -44, 23);
  snowball(-3, -73, 19);

  // The scarf wraps around the neck and follows the curve of the body.
  const scarf = context.createLinearGradient(-20, -57, 17, -47);
  scarf.addColorStop(0, '#7e4c2b');
  scarf.addColorStop(.5, '#c78a52');
  scarf.addColorStop(1, '#845332');
  context.strokeStyle = scarf;
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(-19, -58); context.quadraticCurveTo(-3, -47, 15, -57);
  context.moveTo(10, -54); context.quadraticCurveTo(18, -46, 17, -32);
  context.stroke();

  context.fillStyle = '#263849';
  for (const y of [-40, -29, -16]) {
    context.beginPath();
    context.arc(-1, y, 2.1, 0, Math.PI * 2);
    context.fill();
  }
  for (const x of [-10, 3]) {
    const glow = context.createRadialGradient(x, -76, 1, x, -76, 9);
    glow.addColorStop(0, 'rgba(202,253,255,.95)');
    glow.addColorStop(.3, 'rgba(97,220,255,.46)');
    glow.addColorStop(1, 'rgba(97,220,255,0)');
    context.fillStyle = glow;
    context.fillRect(x - 9, -85, 18, 18);
    context.beginPath();
    context.arc(x, -76, 2.8, 0, Math.PI * 2);
    context.fillStyle = '#244d65'; context.fill();
    context.beginPath();
    context.arc(x, -76.5, 1.65, 0, Math.PI * 2);
    context.fillStyle = '#caffff'; context.fill();
  }
  context.beginPath();
  context.moveTo(-2, -71); context.quadraticCurveTo(8, -71, 13, -68);
  context.lineTo(-2, -67); context.closePath();
  context.fillStyle = '#bf723f'; context.fill();

  context.fillStyle = '#273547';
  context.beginPath();
  context.moveTo(-17, -86); context.quadraticCurveTo(-19, -102, -8, -104);
  context.quadraticCurveTo(8, -108, 13, -89);
  context.closePath(); context.fill();
  context.strokeStyle = '#b88c5a';
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(-18, -87); context.quadraticCurveTo(-4, -85, 13, -90);
  context.stroke();
  context.restore();
}

function drawPine(context, x, ground, size, seed) {
  context.save();
  context.translate(x, ground);
  context.scale(size / 90, size / 90);
  context.fillStyle = '#564f4d';
  context.fillRect(-2, -17, 4, 17);

  // Paint tapered, irregular branch tiers from bottom to top.
  for (let tier = 4; tier >= 0; tier--) {
    const top = -90 + tier * 13;
    const spread = 9 + tier * 4.8;
    const left = spread * (.82 + snowNoise(seed + tier) * .32);
    const right = spread * (.78 + snowNoise(seed + tier + 19) * .32);
    const needles = context.createLinearGradient(-left, 0, right, 0);
    needles.addColorStop(0, '#7993a2');
    needles.addColorStop(.44, '#3a5966');
    needles.addColorStop(1, '#182d3c');
    context.fillStyle = needles;
    context.beginPath();
    context.moveTo(-1, top);
    context.quadraticCurveTo(-left * .36, top + 18, -left, top + 34);
    context.quadraticCurveTo(-left * .48, top + 31, -2, top + 37);
    context.quadraticCurveTo(right * .55, top + 31, right, top + 34);
    context.quadraticCurveTo(right * .31, top + 19, -1, top);
    context.fill();

    context.fillStyle = '#aac3d7';
    context.beginPath();
    context.moveTo(-1, top + 2);
    context.quadraticCurveTo(-left * .34, top + 17, -left * .9, top + 31);
    context.quadraticCurveTo(-left * .49, top + 30, -left * .24, top + 26);
    context.quadraticCurveTo(-left * .06, top + 27, right * .1, top + 23);
    context.lineTo(right * .68, top + 29);
    context.quadraticCurveTo(right * .33, top + 20, -1, top + 2);
    context.fill();
  }
  context.restore();
}

function drawCabin(context, x, ground, scale) {
  context.save();
  context.translate(x, ground);
  context.scale(scale, scale);

  const walls = context.createLinearGradient(-44, 0, 38, 0);
  walls.addColorStop(0, '#694e45');
  walls.addColorStop(1, '#3a3339');
  context.fillStyle = walls;
  context.fillRect(-43, -53, 86, 54);
  context.fillStyle = '#252d39';
  context.fillRect(43, -52, 12, 53);
  context.strokeStyle = '#ae88744a';
  context.lineWidth = 1;
  for (let y = -43; y < 0; y += 7) {
    context.beginPath();
    context.moveTo(-43, y);
    context.lineTo(43, y);
    context.stroke();
  }

  context.fillStyle = '#645351';
  context.fillRect(19, -87, 12, 29);
  context.fillStyle = '#c4d8e4';
  context.fillRect(17, -90, 16, 5);

  const roof = new Path2D('M-53 -49 L-8 -88 Q-5 -90 0 -87 L56 -56 L64 -48 L55 -44 L-52 -44 Z');
  context.fillStyle = '#273442';
  context.fill(roof);
  const roofSnow = context.createLinearGradient(0, -88, 0, -46);
  roofSnow.addColorStop(0, '#fbfcff');
  roofSnow.addColorStop(1, '#b3cbde');
  context.fillStyle = roofSnow;
  context.beginPath();
  context.moveTo(-56, -49);
  context.quadraticCurveTo(-45, -56, -32, -70);
  context.quadraticCurveTo(-15, -86, -10, -89);
  context.quadraticCurveTo(-5, -94, 1, -90);
  context.lineTo(53, -62);
  context.quadraticCurveTo(60, -60, 64, -51);
  context.quadraticCurveTo(60, -47, 55, -49);
  context.quadraticCurveTo(27, -64, -6, -81);
  context.quadraticCurveTo(-33, -57, -49, -47);
  context.quadraticCurveTo(-55, -44, -56, -49);
  context.fill();

  // Warm lights follow the slope of the roof.
  context.shadowColor = '#ffb15c';
  context.shadowBlur = 6;
  context.fillStyle = '#ffdc9c';
  for (let x = -43; x < 51; x += 9) {
    const y = -77 + Math.abs(x + 6) * (x < -6 ? .8 : .56);
    context.beginPath();
    context.arc(x, y, 1.35, 0, Math.PI * 2);
    context.fill();
  }
  context.shadowBlur = 0;
  context.fillStyle = '#2c262a';
  context.fillRect(15, -35, 15, 36);
  context.fillStyle = '#c99662';
  context.fillRect(25, -17, 2, 2);
  context.fillStyle = '#392c2c';
  context.fillRect(-32, -36, 29, 24);
  context.shadowColor = '#ffb667';
  context.shadowBlur = 13;
  context.fillStyle = '#ffd196';
  context.fillRect(-29, -33, 23, 18);
  context.shadowBlur = 0;
  context.fillStyle = '#98633f';
  context.fillRect(-19, -33, 2, 18);
  context.fillRect(-29, -25, 23, 2);
  context.restore();
}

function drawTracks(context, width, ground, cabinX, cabinY, scale) {
  const reach = Math.min(width * .2, 142 * scale);
  for (let step = 0; step < 10; step++) {
    const progress = (step + 1) / 11;
    const x = cabinX + 22 * scale - reach * progress ** 1.25;
    const y = cabinY + (ground - cabinY) * progress;
    const offset = step % 2 === 0 ? 2 : -2;
    context.beginPath();
    context.ellipse(x, y + offset, (1.2 + progress * 2.5) * scale, (1 + progress * .9) * scale, -.26, 0, 2 * Math.PI);
    context.fillStyle = 'rgba(49,80,110,.25)';
    context.fill();
  }
}

export default function Snowbank() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    const texture = makeSnowTexture(context);

    function draw() {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawMountains(context, width, height);
      const count = Math.ceil(width / 5) + 1;
      const ridge = (base, wave, seed) => Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1);
        const hill = Math.cos((t * 2 - .15) * Math.PI) * .5 + .5;
        const drifts = snowNoise(t * 7 + seed) + .16 * snowNoise(t * 32 + seed);
        return height * (base + wave * hill + .075 * drifts);
      });
      const distant = ridge(.17, .13, 8);
      const middle = ridge(.1, .095, 24);
      const foreground = ridge(.03, .055, 51);
      const groundAt = (layer, x) => height - layer[Math.round(x / width * (count - 1))];

      // A dark tree line behind the snow gives the clearing some depth.
      context.fillStyle = '#142940';
      context.beginPath();
      context.moveTo(0, height);
      for (let x = 0; x < width; x += 4) {
        const y = groundAt(distant, x);
        const tip = height * (.02 + .14 * snowNoise(x / 67) * snowNoise(x * .4));
        context.lineTo(x, y + 2);
        context.lineTo(x + 2, y - tip);
        context.lineTo(x + 5, y + 2);
      }
      context.lineTo(width, height);
      context.fill();
      context.globalAlpha = .55;
      paintSnow(context, distant, width, height, texture, 1.2);
      context.globalAlpha = 1;

      const scale = Math.min(1.4, width / 635, height / 145);
      const snowmanX = Math.min(width * .15, 122 * scale);
      const cabinX = width - Math.min(width * .18, 150 * scale);
      const trees = [[-85, 86], [74, 120], [112, 73], [147, 91], [205, 48], [226, 62]];
      for (const [offset, size] of trees) {
        const x = snowmanX + offset * scale;
        const right = cabinX - offset * scale;
        if (x > width * .46) continue;
        const ground = groundAt(middle, x) + 4;
        drawPine(context, x, ground, Math.min(ground - 4, size * scale), size);
        const rightGround = groundAt(middle, right) + 4;
        drawPine(context, right, rightGround, Math.min(rightGround - 4, (size - 9) * scale), size + 9);
      }
      context.globalAlpha = .85;
      paintSnow(context, middle, width, height, texture, 1.1);
      context.globalAlpha = 1;

      const cabinScale = scale * .88;
      const cabinY = groundAt(middle, cabinX) + 3;
      drawCabin(context, cabinX, cabinY, cabinScale);
      const snowmanY = groundAt(foreground, snowmanX) - 2;
      drawSnowman(context, snowmanX, snowmanY, scale * 1.08, texture);
      paintSnow(context, foreground, width, height, texture);
      drawTracks(context, width, height - 2, cabinX, cabinY, cabinScale);
    }

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvasRef} className="snowbank" aria-hidden="true"/>;
}
