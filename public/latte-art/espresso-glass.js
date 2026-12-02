import { MAX_ESPRESSO_ML } from './barista-prep-model.js';

export const ESPRESSO_GLASS_X = 435;
const RIM_Y = 416;
const BOWL_DEPTH = 84;
const BOWL_RADIUS = 66;
const GLASS_CAPACITY = 90;
const SEGMENTS = 84;
const REFLECTION_SCALE = 2;
const BOUNDS = { x: 348, y: 390, width: 174, height: 154 };

function bowlRadius(depth) {
  return BOWL_RADIUS * (1 - .12 * depth) * Math.sqrt(Math.max(0, 1 - depth ** 2.15));
}

// Integrate the inner bowl from the bottom to the rim. The area also gives
// near-linear rise in the upper part and a quicker rise over the round floor.
const volumes = [0];
for (let step = 1; step <= SEGMENTS; step++) {
  const shallow = bowlRadius(1 - step / SEGMENTS);
  const deep = bowlRadius(1 - (step - 1) / SEGMENTS);
  volumes.push(volumes[step - 1] + (shallow ** 2 + deep ** 2) / 2);
}
const fullVolume = volumes[SEGMENTS];

export function espressoSurface(volume) {
  const fraction = Math.max(0, Math.min(MAX_ESPRESSO_ML, volume)) / GLASS_CAPACITY;
  const capacity = fullVolume * fraction;
  let low = 0;
  let high = SEGMENTS;
  while (high - low > 1) {
    const middle = (high + low) >> 1;
    if (volumes[middle] < capacity) low = middle;
    else high = middle;
  }
  const proportion = (capacity - volumes[low]) / (volumes[high] - volumes[low]);
  const depth = 1 - (low + proportion) / SEGMENTS;
  const y = RIM_Y + BOWL_DEPTH * depth;
  const width = bowlRadius(depth);
  return { y, width, height: width * .35, landingY: y + width * .047, depth };
}

function linear(ctx, x, y, x2, y2, stops) {
  const gradient = ctx.createLinearGradient(x, y, x2, y2);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

export function paintEspressoBody(ctx, shot, { y, width, height, depth }) {
  ctx.beginPath();
  ctx.ellipse(ESPRESSO_GLASS_X, y, width, height, 0, Math.PI, 0, true);
  // Trace both walls down to the same round floor used by espressoSurface.
  for (let step = 0; step <= 24; step++) {
    const level = depth + (1 - depth) * step / 24;
    const radius = bowlRadius(level);
    ctx.lineTo(ESPRESSO_GLASS_X + radius, RIM_Y + BOWL_DEPTH * level + radius * .16);
  }
  for (let step = 23; step >= 0; step--) {
    const level = depth + (1 - depth) * step / 24;
    const radius = bowlRadius(level);
    ctx.lineTo(ESPRESSO_GLASS_X - radius, RIM_Y + BOWL_DEPTH * level + radius * .16);
  }
  ctx.closePath();
  const golden = Math.round(shot.blonding * 17);
  ctx.fillStyle = linear(ctx, 435, y + height * .72, 435, 504, [
    [0, `rgb(${161 + golden} ${91 + golden} ${49 + golden})`],
    [.12, `rgb(${105 + golden} ${49 + golden} 24)`],
    [.25, '#522416'], [.65, '#2f150f'], [.89, '#351710'], [1, '#652f18'],
  ]);
  ctx.fill();
  ctx.fillStyle = linear(ctx, ESPRESSO_GLASS_X - width, y, ESPRESSO_GLASS_X + width, y, [
    [0, '#d58b496d'], [.12, '#b272343f'], [.35, '#7d42230b'], [.69, '#1309021e'],
    [.88, '#1c0c092b'], [1, '#d280484f'],
  ]);
  ctx.fill();
}

function fill(ctx, silhouette, color) {
  ctx.fillStyle = color;
  ctx.fill(new Path2D(silhouette));
}

function stroke(ctx, silhouette, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(silhouette));
}

function smoothBand(distance, spread) {
  return Math.exp(-((distance / spread) ** 2));
}

function paintRefraction(ctx, backing) {
  const { x, y, width, height } = BOUNDS;
  const pad = 24;
  const span = width + pad * 2;
  const pixels = backing.getContext('2d').getImageData(x - pad, y - pad, span, height + 2 * pad).data;
  const refracted = ctx.createImageData(width, height);

  // Approximate the refraction of the four glass/air interfaces. Pull the
  // background toward the two curved rims and the rounded inner and outer
  // bases. The warped pixels come from this scene's actual tray and scale.
  for (let row = 0; row < height; row++) {
    const py = y + row;
    const down = Math.max(0, Math.min(1, (py - RIM_Y) / 118));
    const outside = 76 - 25 * down ** 2.7;
    const inside = 68 - 28 * down ** 2.3;
    for (let col = 0; col < width; col++) {
      const dx = x + col - ESPRESSO_GLASS_X;
      const outer = smoothBand(Math.abs(dx) - outside + 5, 10);
      const inner = smoothBand(Math.abs(dx) - inside + 7, 11);
      const bowl = Math.max(0, 1 - (dx / 65) ** 2);
      const innerHeel = smoothBand(py - (500 + bowl * 12), 11) * bowl;
      const outerHeel = smoothBand(py - (522 + bowl * 11), 8) * bowl;
      const mouth = smoothBand(py - (416 + bowl * 16), 8) * bowl;
      const sx = col + pad + dx * (.095 * bowl - .20 * inner + .24 * outer);
      const sy = row + pad + 8 * inner - 4 * outer + 15 * innerHeel - 9 * outerHeel - 9 * mouth;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      const offset = (iy * span + ix) * 4;
      const destination = (row * width + col) * 4;
      const fx = sx - ix;
      const fy = sy - iy;
      for (let channel = 0; channel < 3; channel++) {
        const i = offset + channel;
        const a = pixels[i] + (pixels[i + 4] - pixels[i]) * fx;
        const b = pixels[i + span * 4] + (pixels[i + span * 4 + 4] - pixels[i + span * 4]) * fx;
        refracted.data[destination + channel] = a + (b - a) * fy;
      }
      refracted.data[destination + 3] = 255;
    }
  }
  ctx.putImageData(refracted, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(-x, -y);
  fill(ctx, 'M359 416 C359 386 511 386 511 416 C509 453 501 489 490 511 C481 528 462 536 435 536 C407 536 389 528 380 511 C369 489 361 453 359 416Z', '#fff');
  ctx.globalCompositeOperation = 'source-over';
}

function paintRearGlass(ctx) {
  const tint = linear(ctx, 360, 406, 512, 493, [
    [0, '#bad4d63b'], [.16, '#daf7f41a'], [.33, '#babda915'], [.55, '#c8dfdc04'], [.85, '#1c292938'], [1, '#a6c0bd33'],
  ]);
  fill(ctx, 'M360 416 C362 446 369 484 382 511 C392 530 415 535 435 535 C456 535 478 529 489 511 C502 484 509 447 510 416 C506 400 369 400 360 416Z', tint);
  stroke(ctx, 'M360 416 C360 387 510 387 510 416', '#111817bf', 2.7);
  stroke(ctx, 'M361 414 C367 388 501 388 509 414', linear(ctx, 362, 404, 510, 410, [
    [0, '#c7d9d3df'], [.33, '#e8eee0a1'], [.62, '#a5bcb780'], [1, '#dfeae0c2'],
  ]), 1.65);
  stroke(ctx, 'M368 419 C371 391 499 391 502 419', '#1523208b', 1.7);
  stroke(ctx, 'M372 420 C377 395 490 394 499 419', '#dce8dc62', 1.1);
  fill(ctx, 'M365 419 C371 451 375 478 389 497 C401 514 420 518 435 518 C455 518 474 510 485 495 C495 478 501 445 505 420 C504 466 493 500 482 513 C468 530 410 533 391 516 C377 504 365 459 365 419Z',
    linear(ctx, 435, 449, 443, 530, [[0, '#cfe9e403'], [.55, '#d4e5d311'], [.81, '#b5d0c127'], [1, '#b6d6c62f']]));
}

function paintFrontGlass(ctx) {
  ctx.lineCap = 'round';
  // The inner bowl ends above the foot. Dark transmission and light reflected
  // from the scale meet in separate bands at the base.
  stroke(ctx, 'M369 425 C374 466 383 493 398 506 C415 520 454 520 473 506 C487 494 497 466 501 425', '#121a19ab', 3.9);
  stroke(ctx, 'M371 428 C376 465 385 493 401 506 C414 517 453 519 469 507 C484 497 493 467 499 428',
    linear(ctx, 369, 451, 501, 512, [[0, '#e0ece1a8'], [.28, '#c2d8cd86'], [.55, '#c9dec3c3'], [.78, '#a8c7b696'], [1, '#dbe8de63']]), 1.45);
  stroke(ctx, 'M377 442 C382 476 394 499 408 507 C421 515 446 515 460 509', '#dfe9db46', 1.15);
  stroke(ctx, 'M359 416 C360 444 367 491 380 511 C394 535 420 536 435 536 C462 536 482 529 490 511 C503 488 509 445 511 416', '#101a18c2', 3.3);
  stroke(ctx, 'M360 417 C361 450 369 489 381 511 C393 531 415 535 435 535 C460 535 480 529 490 510 C502 488 510 445 510 417',
    linear(ctx, 359, 419, 512, 498, [[0, '#e7f2e4ce'], [.24, '#cadbd082'], [.53, '#b9d5c17e'], [.68, '#647e74a6'], [.85, '#b7d4c68d'], [1, '#edf9e9cf']]), 1.8);
  stroke(ctx, 'M384 515 C396 529 415 531 433 531 C453 531 473 527 484 516', '#c6dac58a', 2.25);
  stroke(ctx, 'M395 522 C407 528 424 530 442 529 C454 528 465 524 472 520', '#eef2d492', 1.22);
  fill(ctx, 'M365 421 C367 451 371 475 380 493 Q389 512 403 520 C391 515 383 508 375 486 C369 468 367 446 365 421Z',
    linear(ctx, 363, 420, 401, 517, [[0, '#f4fbeb64'], [.3, '#fff5d681'], [.74, '#e8f1db1f'], [1, '#dce9bc05']]));
  fill(ctx, 'M371 428 C375 454 378 473 387 489 C383 467 379 449 378 431Z',
    linear(ctx, 371, 423, 384, 484, [[0, '#f9edd42f'], [.28, '#f3efe252'], [1, '#f7e1b600']]));
  fill(ctx, 'M374 424 C378 448 383 469 393 491 C388 465 386 451 387 434 Q381 431 374 424Z',
    linear(ctx, 374, 438, 392, 451, [[0, '#f6f4df04'], [.28, '#faf2dc33'], [.64, '#fff7e213'], [1, '#fcf4db00']]));
  fill(ctx, 'M495 429 C493 452 488 480 478 501 C489 490 501 455 503 425Z',
    linear(ctx, 495, 425, 491, 493, [[0, '#dfefeb38'], [.57, '#d8efe45c'], [1, '#dae8dd08']]));
  stroke(ctx, 'M359 416 C364 445 506 445 511 416', '#15201ece', 3.7);
  stroke(ctx, 'M360 416 C367 444 505 442 510 416',
    linear(ctx, 359, 415, 510, 429, [[0, '#f3fdeaed'], [.22, '#f6f4e3ff'], [.46, '#ccded1b1'], [.66, '#94a7a1e4'], [1, '#f1f7ebef']]), 2.1);
  stroke(ctx, 'M369 424 C387 443 475 444 498 425', '#f8f5db94', 1.04);
}

export function createEspressoGlass(backing) {
  const { x, y, width, height } = BOUNDS;
  const document = backing.ownerDocument;
  const rear = document.createElement('canvas');
  rear.width = width;
  rear.height = height;
  const backContext = rear.getContext('2d');
  paintRefraction(backContext, backing);
  paintRearGlass(backContext);
  const front = document.createElement('canvas');
  front.width = width * REFLECTION_SCALE;
  front.height = height * REFLECTION_SCALE;
  const frontContext = front.getContext('2d');
  frontContext.setTransform(REFLECTION_SCALE, 0, 0, REFLECTION_SCALE, -x * REFLECTION_SCALE, -y * REFLECTION_SCALE);
  paintFrontGlass(frontContext);
  return { rear, front, x, y, width, height };
}
