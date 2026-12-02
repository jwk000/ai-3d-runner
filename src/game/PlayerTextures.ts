import * as THREE from 'three';

/**
 * 角色贴图全部在运行时用 Canvas 程序化绘制，不依赖外部图片资源。
 * 这样角色在 GitHub Pages / 单文件构建下也能保持完整外观，
 * 同时满足"有贴图"的要求：皮肤、头发、球衣、号码布、短裤、鞋面、鞋底都使用真实纹理。
 */

export interface PlayerTextureSet {
  /** 头部等大面积皮肤 */
  skin: THREE.CanvasTexture;
  /** 四肢皮肤，重复次数更高，避免胶囊 UV 拉伸 */
  skinLimb: THREE.CanvasTexture;
  /** 脸部五官贴图（透明底，贴在脸前曲面） */
  face: THREE.CanvasTexture;
  /** 头发 */
  hair: THREE.CanvasTexture;
  /** 球衣 + 后背号码布 07 */
  jersey: THREE.CanvasTexture;
  /** 运动短裤布料 */
  shorts: THREE.CanvasTexture;
  /** 鞋面 */
  shoe: THREE.CanvasTexture;
  /** 鞋底橡胶 */
  sole: THREE.CanvasTexture;
}

interface CanvasPair {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

let cached: PlayerTextureSet | null = null;

export function getPlayerTextures(): PlayerTextureSet {
  if (!cached) cached = buildTextureSet();
  return cached;
}

function buildTextureSet(): PlayerTextureSet {
  const skinCanvas = drawSkin();
  const skin = textureFrom(skinCanvas, { repeat: [1, 1] });
  const skinLimb = textureFrom(skinCanvas, { repeat: [1.6, 2.1] });

  return {
    skin,
    skinLimb,
    face: textureFrom(drawFace(), { repeat: [1, 1] }),
    hair: textureFrom(drawHair(), { repeat: [1, 1] }),
    jersey: textureFrom(drawJersey(), { repeat: [1, 1] }),
    shorts: textureFrom(drawShorts(), { repeat: [1, 1] }),
    shoe: textureFrom(drawShoe(), { repeat: [1, 1] }),
    sole: textureFrom(drawSole(), { repeat: [1, 1] }),
  };
}

/* ------------------------------------------------------------------ */
/* Canvas helpers                                                      */
/* ------------------------------------------------------------------ */

function createCanvas(width: number, height = width): CanvasPair {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建 2D 画布上下文，角色贴图生成失败');
  return { canvas, ctx };
}

function textureFrom(
  canvas: HTMLCanvasElement,
  opts: { repeat?: [number, number] } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

/** 稳定的伪随机，保证每次刷新贴图一致 */
function hash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** 布料编织纹理：横向 + 纵向极淡的线，近距离看有织物感 */
function weave(
  ctx: CanvasRenderingContext2D,
  size: number,
  lightAlpha: number,
  darkAlpha: number,
  step = 4,
): void {
  ctx.save();
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += step) {
    ctx.strokeStyle = `rgba(255,255,255,${lightAlpha})`;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }
  for (let x = 0; x < size; x += step) {
    ctx.strokeStyle = `rgba(0,0,0,${darkAlpha})`;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, size);
    ctx.stroke();
  }
  ctx.restore();
}

/** 细密噪点，让纯色材质不至于像塑料 */
function speckle(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  seed: number,
  light: string,
  dark: string,
): void {
  for (let i = 0; i < count; i += 1) {
    const x = hash(seed + i * 1.37) * size;
    const y = hash(seed + i * 2.71 + 9.3) * size;
    const a = 0.04 + hash(seed + i * 4.13) * 0.09;
    ctx.fillStyle = i % 3 === 0 ? light : dark;
    ctx.globalAlpha = a;
    ctx.fillRect(x, y, 1 + hash(seed + i) * 1.6, 1);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* Skin                                                                */
/* ------------------------------------------------------------------ */

function drawSkin(): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#f5c9ac');
  g.addColorStop(0.45, '#eebe9d');
  g.addColorStop(1, '#ddaa8c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 暖色斑驳
  for (let i = 0; i < 24; i += 1) {
    const x = hash(i * 3.1) * size;
    const y = hash(i * 5.7 + 2) * size;
    const r = 12 + hash(i * 7.3) * 26;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(255,214,188,0.16)');
    rg.addColorStop(1, 'rgba(255,214,188,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 18; i += 1) {
    const x = hash(i * 2.3 + 40) * size;
    const y = hash(i * 9.1 + 7) * size;
    const r = 10 + hash(i * 4.9) * 22;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(196,136,108,0.10)');
    rg.addColorStop(1, 'rgba(196,136,108,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  speckle(ctx, size, 520, 17.3, '#ffe0c4', '#c98f6c');
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Face                                                                */
/* ------------------------------------------------------------------ */

function drawFace(): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  // 腮红
  for (const cx of [40, 216]) {
    const rg = ctx.createRadialGradient(cx, 160, 2, cx, 160, 28);
    rg.addColorStop(0, 'rgba(255,116,120,0.34)');
    rg.addColorStop(1, 'rgba(255,116,120,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(cx, 160, 28, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 眉毛
  ctx.strokeStyle = '#4b2a20';
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  for (const [cx, dir] of [
    [74, -1],
    [182, 1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - 21 * dir, 94);
    ctx.quadraticCurveTo(cx, 86, cx + 21 * dir, 92);
    ctx.stroke();
  }

  // 眼睛
  const drawEye = (cx: number, cy: number, flip: number): void => {
    ctx.save();
    // 眼白
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 1);
    ctx.quadraticCurveTo(cx, cy - 23, cx + 30, cy + 1);
    ctx.quadraticCurveTo(cx, cy + 17, cx - 30, cy + 1);
    ctx.closePath();
    ctx.fillStyle = '#fffaf4';
    ctx.fill();
    ctx.clip();

    // 虹膜
    const iris = ctx.createRadialGradient(cx - 2, cy - 5, 2, cx, cy + 2, 17);
    iris.addColorStop(0, '#7b4a2e');
    iris.addColorStop(0.55, '#4a291a');
    iris.addColorStop(1, '#24120b');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // 瞳孔
    ctx.fillStyle = '#120a07';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, 5.8, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx - 5, cy - 6, 5, 4.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(cx + 5.5, cy + 9, 2.4, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 上眼线（外眼角上挑）
    ctx.strokeStyle = '#2b1611';
    ctx.lineWidth = 6.4;
    ctx.beginPath();
    ctx.moveTo(cx - 31, cy + 1);
    ctx.quadraticCurveTo(cx, cy - 25, cx + 31, cy);
    ctx.stroke();
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx + 26 * flip, cy - 2);
    ctx.lineTo(cx + 37 * flip, cy - 9);
    ctx.stroke();

    // 下眼线
    ctx.strokeStyle = 'rgba(90,48,34,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 12);
    ctx.quadraticCurveTo(cx, cy + 18, cx + 20, cy + 11);
    ctx.stroke();
  };

  drawEye(74, 124, -1);
  drawEye(182, 124, 1);

  // 鼻子（只留一点阴影）
  ctx.fillStyle = 'rgba(150,90,66,0.35)';
  ctx.beginPath();
  ctx.ellipse(128, 153, 2.6, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 嘴
  ctx.strokeStyle = '#a84a48';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(114, 175);
  ctx.quadraticCurveTo(128, 186, 142, 175);
  ctx.stroke();
  // 下唇高光
  ctx.strokeStyle = 'rgba(255,190,180,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(119, 178);
  ctx.quadraticCurveTo(128, 185, 137, 178);
  ctx.stroke();

  return canvas;
}

/* ------------------------------------------------------------------ */
/* Hair                                                                */
/* ------------------------------------------------------------------ */

function drawHair(): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#4d3225');
  g.addColorStop(0.35, '#36221a');
  g.addColorStop(0.8, '#281711');
  g.addColorStop(1, '#1a0f0b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 发丝：竖向弧线
  for (let i = 0; i < 210; i += 1) {
    const x = hash(i * 1.17) * size;
    const w = 0.7 + hash(i * 2.31) * 1.8;
    const bend = (hash(i * 3.73) - 0.5) * 34;
    const light = i % 4 === 0;
    ctx.strokeStyle = light
      ? `rgba(178,124,88,${0.05 + hash(i * 5.5) * 0.2})`
      : `rgba(10,5,4,${0.06 + hash(i * 7.9) * 0.18})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, -12);
    ctx.quadraticCurveTo(x + bend, size * 0.5, x + bend * 0.4, size + 12);
    ctx.stroke();
  }

  // 头顶柔和高光
  const hl = ctx.createRadialGradient(118, 56, 4, 118, 56, 96);
  hl.addColorStop(0, 'rgba(196,148,108,0.26)');
  hl.addColorStop(1, 'rgba(196,148,108,0)');
  ctx.fillStyle = hl;
  ctx.fillRect(0, 0, size, size);

  speckle(ctx, size, 180, 71.3, '#c08a62', '#0d0705');
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Jersey + race bib                                                   */
/* ------------------------------------------------------------------ */

function drawJersey(): HTMLCanvasElement {
  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  // 侧面暗部 + 主体渐变
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#2fb3a3');
  g.addColorStop(0.4, '#1f9185');
  g.addColorStop(0.78, '#187a70');
  g.addColorStop(1, '#125f58');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  weave(ctx, size, 0.022, 0.02, 4);
  speckle(ctx, size, 900, 3.7, '#7fe3d5', '#0b3f3b');

  // 侧缝条：u=0 / 0.5 是左右两侧（phiStart = PI/2）
  for (const x of [128, 384]) {
    const panel = ctx.createLinearGradient(x, 0, x + 26, 0);
    panel.addColorStop(0, 'rgba(10,44,42,0.55)');
    panel.addColorStop(1, 'rgba(10,44,42,0)');
    ctx.fillStyle = panel;
    ctx.fillRect(x, 0, 26, size);

    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(x + 5, 0, 11, size);
    ctx.fillStyle = 'rgba(242,234,216,0.55)';
    ctx.fillRect(x + 18, 0, 3, size);
    ctx.fillStyle = '#f0715f';
    ctx.fillRect(x + 22, 0, 4, size);
  }

  // 领口
  ctx.fillStyle = '#0d3d38';
  ctx.fillRect(0, 0, size, 30);
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(0, 30, size, 5);
  ctx.fillStyle = 'rgba(240,113,95,0.9)';
  ctx.fillRect(0, 36, size, 3);

  // 下摆
  ctx.fillStyle = 'rgba(8,52,48,0.55)';
  ctx.fillRect(0, size - 26, size, 26);
  ctx.fillStyle = 'rgba(242,234,216,0.55)';
  ctx.fillRect(0, size - 30, size, 4);

  // 胸口小标（u=0.75，位于正面）
  ctx.save();
  ctx.translate(80, 206);
  ctx.fillStyle = 'rgba(10,50,46,0.5)';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, Math.PI * 2);
  ctx.stroke();
  // 闪电
  ctx.fillStyle = '#ffd766';
  ctx.beginPath();
  ctx.moveTo(3, -15);
  ctx.lineTo(-10, 3);
  ctx.lineTo(-1, 3);
  ctx.lineTo(-4, 16);
  ctx.lineTo(10, -4);
  ctx.lineTo(1, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 后背号码布（u=0.5，正对跟随镜头）
  const bibW = 84;
  const bibH = 158;
  const bibX = 256 - bibW / 2;
  const bibY = 112;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#f7f2e6';
  roundRect(ctx, bibX, bibY, bibW, bibH, 10);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#123f3a';
  ctx.lineWidth = 4;
  roundRect(ctx, bibX + 5, bibY + 5, bibW - 10, bibH - 10, 8);
  ctx.stroke();

  // 号码布缝线
  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = 'rgba(18,63,58,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, bibX + 12, bibY + 12, bibW - 24, bibH - 24, 6);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#123f3a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 12px "Arial", sans-serif';
  ctx.fillText('GAP', 256, bibY + 28);
  ctx.font = '800 58px "Arial Black", "Arial", sans-serif';
  ctx.fillText('07', 256, bibY + 88);
  ctx.font = '700 10px "Arial", sans-serif';
  ctx.fillText('RUNNER', 256, bibY + 136);

  // 号码布上的反光条
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(bibX + 20, bibY + 18, bibW - 40, 2);

  return canvas;
}

/* ------------------------------------------------------------------ */
/* Shorts                                                              */
/* ------------------------------------------------------------------ */

function drawShorts(): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#3d4865');
  g.addColorStop(0.6, '#303b55');
  g.addColorStop(1, '#252e44');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 斜纹运动面料
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 9) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.restore();

  weave(ctx, size, 0.02, 0.024, 5);
  speckle(ctx, size, 320, 25.1, '#77839c', '#0b0f18');
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Shoes                                                               */
/* ------------------------------------------------------------------ */

function drawShoe(): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#fbf6e9');
  g.addColorStop(0.55, '#f2ebda');
  g.addColorStop(1, '#ddd3be');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 侧面珊瑚色速度线
  ctx.strokeStyle = '#ef6d5a';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14, 196);
  ctx.bezierCurveTo(80, 176, 142, 128, 236, 118);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, 208);
  ctx.bezierCurveTo(88, 188, 150, 142, 240, 132);
  ctx.stroke();

  // 后跟青绿色补丁
  ctx.fillStyle = '#1f8f84';
  roundRect(ctx, 196, 40, 58, 88, 14);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  roundRect(ctx, 203, 47, 44, 10, 5);
  ctx.fill();

  // 鞋舌 / 鞋带
  ctx.save();
  ctx.translate(104, 52);
  ctx.rotate(-0.12);
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = '#c9c0ad';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-26, i * 22);
    ctx.lineTo(30, i * 22 + 12);
    ctx.stroke();
    ctx.fillStyle = '#8a8273';
    for (const x of [-26, 30]) {
      ctx.beginPath();
      ctx.arc(x, i * 22 + (x < 0 ? 0 : 12), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 鞋头 / 鞋底分界
  ctx.strokeStyle = 'rgba(60,50,40,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 222);
  ctx.lineTo(size, 222);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,108,90,0.12)';
  ctx.fillRect(0, 226, size, size);

  speckle(ctx, size, 260, 44.2, '#ffffff', '#b8ac95');
  return canvas;
}

function drawSole(): HTMLCanvasElement {
  const size = 128;
  const { canvas, ctx } = createCanvas(size);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#efe9d9');
  g.addColorStop(0.6, '#e2dac6');
  g.addColorStop(1, '#cfc5ad');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 橡胶颗粒
  speckle(ctx, size, 260, 63.7, '#fffdf5', '#9c927d');
  ctx.fillStyle = '#ef6d5a';
  ctx.fillRect(0, size - 14, size, 6);
  return canvas;
}
