import * as THREE from 'three';
import { PRNG } from '../util/PRNG';

/** 六面星空仅作为世界背景，不跟随隧道旋转，也不参与墙面光照。 */
export function createStarfieldBackground(): THREE.CubeTexture {
  const random = new PRNG(20261202);
  const size = 1024;
  const faces: HTMLCanvasElement[] = [];
  for (let face = 0; face < 6; face++) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, size, size);
    for (let star = 0; star < 1800; star++) {
      const x = random.range(0, size);
      const y = random.range(0, size);
      const bright = random.bool(0.045);
      const radius = bright ? random.range(1.3, 2.3) : random.range(0.45, 1.1);
      if (bright) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 6);
        glow.addColorStop(0, 'rgba(175,204,255,0.5)');
        glow.addColorStop(1, 'rgba(175,204,255,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius * 6, y - radius * 6, radius * 12, radius * 12);
      }
      ctx.globalAlpha = bright ? 1 : random.range(0.3, 0.85);
      ctx.fillStyle = random.pick(['#ffffff', '#d3e4ff', '#fff0d6']);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    faces.push(canvas);
  }
  const texture = new THREE.CubeTexture(faces);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
