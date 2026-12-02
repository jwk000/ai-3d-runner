import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Player } from '../game/Player';
import type { PlayerModel } from '../game/PlayerModel';

/**
 * 角色预览模式：`/?preview=character&view=front`
 *
 * 只用于开发和验收，不参与正式游戏流程。
 * 支持 view=front | back | side | three（默认 three）以及拖动旋转 / 滚轮缩放。
 */
export function startCharacterPreview(host: HTMLElement, params: URLSearchParams): void {
  document.getElementById('loading')?.remove();
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  const banner = document.getElementById('banner');
  if (banner) banner.style.display = 'none';

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bgMode = params.get('bg') ?? 'dark';
  const lightBg = bgMode === 'light' || bgMode === 'gray';
  const bgColor =
    bgMode === 'light' ? 0xdfe6ef : bgMode === 'gray' ? 0x7c8898 : bgMode === 'slate' ? 0x2c3542 : 0x171c24;
  scene.background = new THREE.Color(bgColor);
  scene.fog = new THREE.Fog(bgColor, 6, 14);

  const camera = new THREE.PerspectiveCamera(
    34,
    window.innerWidth / window.innerHeight,
    0.05,
    50,
  );

  const hemi = new THREE.HemisphereLight(0xdcecff, 0x2a3340, 1.5);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));

  const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
  key.position.set(2.6, 4.2, 3.4);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x9fc6ff, 0.9);
  fill.position.set(-3.2, 2.4, 2.0);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffc190, 1.7);
  rim.position.set(-1.2, 3.0, -3.6);
  scene.add(rim);

  // 脚下接地阴影
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  scene.add(shadow);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 48),
    new THREE.MeshStandardMaterial({ color: 0x222b36, roughness: 0.95, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.002;
  ground.visible = !lightBg;
  scene.add(ground);
  shadow.visible = !lightBg;

  const player = new Player();
  // face 0 时 Player.root 位于隧道地面（y=-4.5），用 stage 把角色放回世界原点
  const stage = new THREE.Group();
  stage.position.y = 4.5;
  stage.add(player.root);
  scene.add(stage);
  player.setSpeed(16.4);
  // 固定相位模式不会走 Player.update，这里先把 root 摆到隧道地面
  player.setFaceInstant(0);

  const freezeParam = params.get('phase');
  const freezePhase = freezeParam != null ? Number.parseFloat(freezeParam) : null;
  const model = (player as unknown as { model: PlayerModel }).model;
  if (freezePhase != null && Number.isFinite(freezePhase)) {
    // 先把阻尼姿态推进到稳定值，避免相机对准的还是第一帧的站姿
    for (let i = 0; i < 90; i += 1) {
      model.updatePose(1 / 60, {
        runPhase: freezePhase,
        speedNorm: 0.9,
        grounded: true,
        verticalVelocity: 0,
        rotationLocked: false,
      });
    }
  }

  const view = params.get('view') ?? 'three';
  const target = new THREE.Vector3(0, 0.86, 0);
  const perspective = params.get('perspective');

  if (perspective === 'game') {
    // 模拟实际游戏镜头，用来检查角色在远处的可读性
    camera.fov = 74;
    camera.updateProjectionMatrix();
    camera.position.set(0, 2.8, -4.0);
    target.set(0, 0.3, 10);
  } else if (view === 'front') {
    camera.position.set(0, 1.02, 4.1);
  } else if (view === 'back') {
    camera.position.set(0, 1.02, -4.1);
  } else if (view === 'side') {
    camera.position.set(4.1, 1.02, 0);
  } else if (view === 'face') {
    // 对准头部当前位置，避免固定机位在跑姿下偏移
    player.root.updateWorldMatrix(true, true);
    const head = player.root.getObjectByName('PlayerHead');
    const headPos = new THREE.Vector3();
    if (head) head.getWorldPosition(headPos);
    camera.position.set(headPos.x + 0.04, headPos.y + 0.03, headPos.z + 2.0);
    target.copy(headPos);
  } else {
    camera.position.set(2.65, 1.5, 3.15);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.45;
  controls.maxDistance = perspective === 'game' ? 30 : 8;
  if (params.get('auto') === '1') {
    controls.autoRotate = true;
    controls.autoRotateSpeed = 3.5;
  }
  controls.update();

  const hint = document.createElement('div');
  hint.textContent = '角色预览 · 拖动旋转 / 滚轮缩放';
  hint.style.cssText =
    'position:absolute;left:20px;bottom:18px;z-index:20;pointer-events:none;' +
    'color:rgba(255,255,255,0.45);font:12px/1.4 system-ui,sans-serif;letter-spacing:0.14em';
  if (params.get('auto') !== '1') host.appendChild(hint);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  let elapsed = 0;
  const fixedStep = 1 / 60;

  const tick = (): void => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (freezePhase != null && Number.isFinite(freezePhase)) {
      // 固定跑步相位，便于截图比对比例
      model.updatePose(fixedStep, {
        runPhase: freezePhase,
        speedNorm: 0.9,
        grounded: true,
        verticalVelocity: 0,
        rotationLocked: false,
      });
    } else {
      // 固定步长推进，保证不同刷新率下的姿态一致
      elapsed += dt;
      while (elapsed >= fixedStep) {
        player.update(fixedStep);
        elapsed -= fixedStep;
      }
      player.updateAnimation(dt);
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  tick();

  (window as Window & { __preview?: unknown }).__preview = {
    THREE,
    player,
    scene,
    camera,
    renderer,
    stage,
  };
}
