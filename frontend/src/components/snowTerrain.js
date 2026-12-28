function noise(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function snowNoise(position) {
  const index = Math.floor(position);
  const fraction = position - index;
  const blend = fraction * fraction * (3 - 2 * fraction);
  return noise(index) * (1 - blend) + noise(index + 1) * blend;
}

export function makeSnowTexture(context) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 144;
  const grain = tile.getContext('2d');
  const pixels = grain.createImageData(tile.width, tile.height);
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const i = (y * tile.width + x) * 4;
      const crystal = Math.random();
      const frost = snowNoise(x / 9 + 20) * snowNoise(y / 7 + x / 29 + 70);
      const light = crystal > .58;
      pixels.data[i] = light ? 251 : 51;
      pixels.data[i + 1] = light ? 253 : 83;
      pixels.data[i + 2] = light ? 255 : 114;
      pixels.data[i + 3] = light ? 25 + crystal * 60 : 5 + frost * 45;
    }
  }
  grain.putImageData(pixels, 0, 0);
  return context.createPattern(tile, 'repeat');
}

function traceRidge(path, ridge, width) {
  const step = width / (ridge.length - 1);
  path.moveTo(0, ridge[0]);
  for (let i = 1; i < ridge.length; i++) {
    path.quadraticCurveTo((i - 1) * step, ridge[i - 1],
      (i - .5) * step, (ridge[i - 1] + ridge[i]) / 2);
  }
  path.lineTo(width, ridge.at(-1));
}

function snowShape(ridge, width, bottom) {
  const path = new Path2D();
  traceRidge(path, ridge, width);
  path.lineTo(width, bottom);
  path.lineTo(0, bottom);
  path.closePath();
  return path;
}

// Paint a powdery crest and a colder compacted slope below it.
export function paintSnow(context, depths, width, baseline, texture, shade = 1) {
  const ridge = depths.map(depth => baseline - depth);
  const slope = depths.map((depth, i) => ridge[i] + depth * (.3 + .28 * snowNoise(i / 12 + 198)));
  const silhouette = snowShape(ridge, width, baseline);
  const crestY = baseline - Math.max(...depths);
  const powder = context.createLinearGradient(0, crestY, width * .08, baseline);
  powder.addColorStop(0, '#fcfdff');
  powder.addColorStop(.52, '#e3eff7');
  powder.addColorStop(1, '#a8bed0');

  context.save();
  context.shadowColor = 'rgba(3, 12, 26, .38)';
  context.shadowBlur = 7;
  context.shadowOffsetY = 3;
  context.fillStyle = powder;
  context.fill(silhouette);
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  context.clip(silhouette);

  const crust = context.createLinearGradient(0, crestY, 0, baseline);
  crust.addColorStop(0, 'rgba(91, 133, 165, .12)');
  crust.addColorStop(.62, `rgba(106, 147, 179, ${.31 * shade})`);
  crust.addColorStop(1, `rgba(36, 67, 99, ${.52 * shade})`);
  context.fillStyle = crust;
  context.fill(snowShape(slope, width, baseline));

  const contours = new Path2D();
  traceRidge(contours, slope.map((y, i) => y - depths[i] * .035), width);
  traceRidge(contours, slope.map((y, i) => y + depths[i] * .22), width);
  context.strokeStyle = 'rgba(248, 253, 255, .29)';
  context.lineWidth = .85;
  context.stroke(contours);

  if (texture) {
    context.fillStyle = texture;
    context.fillRect(0, crestY, width, baseline - crestY);
  }
  context.restore();
}
