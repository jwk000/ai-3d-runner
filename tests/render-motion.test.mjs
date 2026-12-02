import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';
import * as THREE from 'three';

// 直接加载项目 TypeScript，使用现有编译器和 Node 测试器，无浏览器依赖。
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = new Map();
function load(relativePath) {
  const filename = path.resolve(root, relativePath);
  if (modules.has(filename)) return modules.get(filename);
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = name => name.startsWith('.')
    ? load(path.resolve(path.dirname(filename), `${name}.ts`)) : require(name);
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  modules.set(filename, module.exports);
  return module.exports;
}
const { Player } = load('src/game/Player.ts');
const { FollowCamera } = load('src/game/Camera.ts');
const { Engine } = load('src/engine/Engine.ts');
const { CONFIG } = load('src/config.ts');
const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

for (const [name, frames] of [
  ['60 Hz', [1 / 60]], ['120 Hz', [1 / 120]], ['144 Hz', [1 / 144]],
  ['不规则帧间隔', [0.005, 0.012, 0.009, 0.023, 0.007, 0.031]],
]) {
  test(`匀速跑步在 ${name} 下显示位置连续，相机距离恒定`, () => {
    const player = new Player();
    player.resetForRun(12);
    player.setSpeed(CONFIG.player.maxSpeed);
    const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 400);
    const follow = new FollowCamera(camera, player.visualRoot);
    const engine = new Engine(60);
    const world = new THREE.Vector3();
    let previousZ;
    let now = 0;
    engine.fixedUpdate = dt => {
      player.capturePreviousPosition();
      player.update(dt);
      player.advance(dt);
    };
    engine.lateUpdate = (dt, alpha) => {
      const physicalZ = player.worldZ();
      player.interpolatePosition(alpha);
      player.updateAnimation(dt);
      follow.update(dt);
      player.visualRoot.getWorldPosition(world);
      near(player.worldZ(), physicalZ);
      near(camera.position.z - world.z, CONFIG.camera.offset[2]);
      if (now > 0.1 && previousZ !== undefined) near((world.z - previousZ) / dt, player.speed);
      previousZ = world.z;
    };
    const oldRaf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    try {
      engine.running = true;
      for (let i = 0; i < 600; i++) {
        now += frames[i % frames.length];
        engine.tick(now * 1000);
      }
    } finally {
      globalThis.requestAnimationFrame = oldRaf;
    }
  });
}

test('跳跃和切道插值不改变物理位置；坐标重置和重新开局不会拉扯角色', () => {
  const player = new Player();
  player.resetForRun(501);
  player.capturePreviousPosition();
  const previous = player.root.position.clone();
  player.trySetLane(0);
  player.jump();
  player.update(1 / 60);
  const current = player.root.position.clone();
  const world = new THREE.Vector3();
  for (const alpha of [0, 0.25, 0.5, 1]) {
    player.interpolatePosition(alpha);
    player.visualRoot.getWorldPosition(world);
    near(world.distanceTo(previous.clone().lerp(current, alpha)), 0);
    near(player.root.position.distanceTo(current), 0);
  }
  player.interpolatePosition(0.4);
  const camera = new THREE.PerspectiveCamera();
  const follow = new FollowCamera(camera, player.visualRoot);
  player.visualRoot.getWorldPosition(world);
  const before = world.clone().sub(camera.position);
  player.shiftZ(-501);
  follow.shiftZ(-501);
  player.interpolatePosition(0.4);
  follow.update(0);
  player.visualRoot.getWorldPosition(world);
  near(world.sub(camera.position).distanceTo(before), 0);
  player.resetForRun(12);
  player.interpolatePosition(0);
  near(player.visualRoot.position.length(), 0);
  let particleCount = 0;
  player.root.traverse(object => { if (object.isPoints) particleCount++; });
  assert.equal(particleCount, 0);
});

const { TunnelRotator } = load('src/game/Tunnel/Rotator.ts');
const { TunnelManager } = load('src/game/Tunnel/TunnelManager.ts');
const { PRNG } = load('src/util/PRNG.ts');
const { Input } = load('src/engine/Input.ts');
const { GameState } = load('src/game/GameState.ts');
const { EventBus } = load('src/util/EventBus.ts');
// 只替换浏览器音频边界，其余使用实际输入、游戏、物理和翻面代码。
modules.set(path.join(root, 'src/audio/AudioManager.ts'), { AudioManager: class {} });
const { Game } = load('src/game/Game.ts');
function makeGame() {
  const game = Object.create(Game.prototype);
  game.player = new Player();
  game.rotator = new TunnelRotator();
  game.tunnel = new TunnelManager(new PRNG(123));
  game.state = new GameState();
  game.input = new Input();
  game.input.handler = action => game.onAction(action);
  game.hud = { hideBanner() {}, showBanner() {}, setStats() {} };
  game.bus = new EventBus();
  game.camera = new FollowCamera(new THREE.PerspectiveCamera(), game.player.visualRoot);
  game.beginRun();
  game.tunnel.visibleGaps = () => [];
  return game;
}
const press = (game, code) => game.input.onKeyDown({ code, preventDefault() {} });
const stepGame = (game, count) => {
  for (let i = 0; i < count; i++) {
    game.fixedUpdate(1 / 60);
    game.lateUpdate(1 / 60, 0.5);
  }
};

for (const face of [0, 1, 2, 3]) {
  for (const dir of [-1, 1]) {
    test(`面 ${face} 向 ${dir} 地面翻转立即切面，身体随面转动，中途可反向返回`, () => {
      const game = makeGame();
      const initialAngle = -face * Math.PI / 2;
      const initialLane = dir < 0 ? 0 : 2;
      game.rotator.reset(face, initialAngle);
      game.tunnel.currentFace = face;
      game.player.setSurfaceAngle(initialAngle);
      game.player.setSurfaceState(face, initialLane);
      game.previousTunnelAngle = initialAngle;
      const targetFace = (face + (dir < 0 ? 1 : 3)) % 4;
      press(game, dir < 0 ? 'ArrowLeft' : 'ArrowRight');
      assert.equal(game.player.face, targetFace);
      assert.equal(game.tunnel.currentFace, targetFace);
      assert.equal(game.player.lane, dir < 0 ? 2 : 0);
      assert.equal(game.player.isGrounded, true);
      assert.equal(game.rotator.isActive(), true);
      // 脚底立即贴到新面；方向也应为该面的内法线。
      game.player.interpolatePosition(1, initialAngle);
      const phi = targetFace * Math.PI / 2 + initialAngle;
      const normal = new THREE.Vector3(-Math.sin(phi), Math.cos(phi), 0);
      near(game.player.root.position.dot(normal), -CONFIG.tunnel.size / 2);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(game.player.visualRoot.quaternion);
      near(up.dot(normal), 1);
      stepGame(game, 12);
      const partialAngle = game.rotator.getAngle();
      assert(Math.abs(partialAngle - initialAngle) > 0.01);
      const shownAngle = (game.previousTunnelAngle + partialAngle) / 2;
      near(Math.cos(game.player.visualRoot.rotation.z - targetFace * Math.PI / 2 - shownAngle), 1);
      // 走真实 Input 路径，确保方向键没有被锁住或排队。
      press(game, dir < 0 ? 'ArrowRight' : 'ArrowLeft');
      assert.equal(game.player.face, face);
      assert.equal(game.player.lane, initialLane);
      near(game.rotator.getAngle(), partialAngle);
      game.fixedUpdate(1 / 60);
      assert(Math.abs(game.rotator.getAngle() - initialAngle) < Math.abs(partialAngle - initialAngle));
      stepGame(game, 90);
      near(game.rotator.getAngle(), initialAngle);
      assert.equal(game.rotator.isActive(), false);
      assert.equal(game.player.face, face);
      assert.equal(game.state.phase, 'running');
      near(game.player.localY, 0);
    });
  }
}

test('尚未转动就反向、快速来回和连续四面旋转均准确落到目标角度', () => {
  const rotator = new TunnelRotator();
  rotator.startRotation(1, -Math.PI / 2);
  rotator.startRotation(0, Math.PI / 2);
  assert.equal(rotator.isActive(), false);
  near(rotator.getAngle(), 0);
  for (let i = 0; i < 20; i++) {
    rotator.startRotation(1, -Math.PI / 2);
    rotator.update(0.015);
    rotator.startRotation(0, Math.PI / 2);
    rotator.update(0.01);
  }
  rotator.update(2);
  near(rotator.getAngle(), 0);
  for (let i = 1; i <= 4; i++) {
    rotator.startRotation(i % 4, -Math.PI / 2);
    rotator.update(CONFIG.camera.rotateDuration + 0.01);
  }
  near(rotator.getAngle(), -Math.PI * 2);
  assert.equal(rotator.currentFace, 0);
});

test('翻面中可切道和起跳，暂停冻结旋转，重开清空翻面状态', () => {
  const game = makeGame();
  press(game, 'ArrowLeft');
  assert.equal(game.player.face, 0);
  assert.equal(game.player.lane, 0);
  press(game, 'ArrowLeft');
  press(game, 'ArrowLeft');
  assert.equal(game.player.lane, 1);
  press(game, 'Space');
  stepGame(game, 5);
  assert(game.player.localY > 0);
  press(game, 'Escape');
  const angle = game.rotator.getAngle();
  stepGame(game, 15);
  near(game.rotator.getAngle(), angle);
  press(game, 'Escape');
  stepGame(game, 1);
  assert.notEqual(game.rotator.getAngle(), angle);
  game.beginRun();
  near(game.rotator.getAngle(), 0);
  assert.equal(game.rotator.isActive(), false);
  assert.equal(game.player.face, 0);
  near(game.player.visualRoot.rotation.z, 0);
});

test('立即进入新面后，空洞判定也立即使用新面', () => {
  const game = makeGame();
  press(game, 'ArrowLeft');
  press(game, 'ArrowLeft');
  game.tunnel.visibleGaps = () => [{ face: 1, laneMask: [false, false, true], zStart: 0, zEnd: 34 }];
  game.fixedUpdate(1 / 60);
  assert.equal(game.state.phase, 'falling');
});

const { TunnelChunk } = load('src/game/Tunnel/TunnelChunk.ts');
function wallHits(chunk, face, lane, localZ) {
  const phi = face * Math.PI / 2 + chunk.group.rotation.z;
  const tangent = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0);
  const outward = new THREE.Vector3(Math.sin(phi), -Math.cos(phi), 0);
  const origin = tangent.multiplyScalar(CONFIG.tunnel.laneOffsets[lane]);
  origin.z = chunk.zStart + localZ;
  chunk.group.updateMatrixWorld(true);
  return new THREE.Raycaster(origin, outward, 0, CONFIG.tunnel.size).intersectObject(chunk.group, true);
}

test('四面所有跑道组合的空洞是真实贯通开口，未挖空区域仍有墙面', () => {
  const chunk = new TunnelChunk();
  for (let mask = 1; mask < 8; mask++) {
    const laneMask = [0, 1, 2].map(lane => Boolean(mask & (1 << lane)));
    chunk.applyData({ zStart: 34, length: 34,
      gaps: [0, 1, 2, 3].map(face => ({face, laneMask, zStart: 7, zEnd: 13})) });
    for (const angle of [0, 0.63, -Math.PI / 2]) {
      chunk.group.rotation.z = angle;
      for (const face of [0, 1, 2, 3]) {
        for (const lane of [0, 1, 2]) {
          assert.equal(wallHits(chunk, face, lane, 10).length === 0, laneMask[lane]);
          for (const z of [3, 20]) {
            const hits = wallHits(chunk, face, lane, z);
            assert(hits.length > 0);
            assert(Math.abs(hits[0].distance - CONFIG.tunnel.size / 2) < 1e-5);
          }
        }
      }
    }
  }
  chunk.reset();
});

test('相邻重叠开口合并，区块平移保持开口和判定一致，回收释放旧几何体', () => {
  const chunk = new TunnelChunk();
  chunk.applyData({ zStart: 68, length: 34, gaps: [
    {face: 0, laneMask: [false, true, false], zStart: 9, zEnd: 16},
    {face: 0, laneMask: [false, true, false], zStart: 5, zEnd: 11},
  ] });
  for (const z of [6, 10, 15]) assert.equal(wallHits(chunk, 0, 1, z).length, 0);
  assert(wallHits(chunk, 0, 1, 18).length > 0);
  chunk.shiftZ(-68);
  assert.equal(chunk.gaps[0].zStart, 9);
  assert.equal(wallHits(chunk, 0, 1, 10).length, 0);
  let disposed = false;
  chunk.group.children[0].geometry.addEventListener('dispose', () => { disposed = true; });
  chunk.applyData({ zStart: 0, length: 34, gaps: [] });
  assert(disposed);
  assert.equal(chunk.group.children.length, 1);
  assert(wallHits(chunk, 0, 1, 10).length > 0);
  chunk.reset();
  assert.equal(chunk.group.children.length, 0);
});
