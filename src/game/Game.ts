import { CONFIG, type FaceIndex, type LaneIndex } from '../config';
import { AudioManager } from '../audio/AudioManager';
import { Engine } from '../engine/Engine';
import { Input } from '../engine/Input';
import { Renderer } from '../engine/Renderer';
import { HUD } from '../ui/HUD';
import { PRNG } from '../util/PRNG';
import { EventBus, type GameEvents } from '../util/EventBus';
import { FollowCamera } from './Camera';
import { checkGap, type PlayerStateForCollision } from './Collision';
import { GameState } from './GameState';
import { Player } from './Player';
import { TunnelRotator } from './Tunnel/Rotator';
import { TunnelManager } from './Tunnel/TunnelManager';
import { clamp, easeOutCubic, lerp } from '../util/math';

export class Game {
  private engine = new Engine(60);
  private renderer: Renderer;
  private input = new Input();
  private hud: HUD;
  private bus = new EventBus<GameEvents>();
  private state = new GameState();
  private rng: PRNG;
  private player: Player;
  private tunnel: TunnelManager;
  private rotator = new TunnelRotator();
  private camera: FollowCamera;
  private audio: AudioManager;
  private previousTunnelAngle = 0;

  constructor(host: HTMLElement) {
    this.hud = new HUD(host);
    this.renderer = new Renderer(host, CONFIG.camera.fovNormal);
    const seed = (Math.random() * 2 ** 31) >>> 0;
    this.rng = new PRNG(seed);
    this.tunnel = new TunnelManager(this.rng);
    this.player = new Player();
    this.renderer.scene.add(this.tunnel.root);
    this.renderer.scene.add(this.player.root);
    this.camera = new FollowCamera(this.renderer.camera, this.player.visualRoot);
    this.audio = new AudioManager(this.bus);
    this.hud.setButtonClickSound(() => this.audio.playClick());

    this.engine.fixedUpdate = (dt) => this.fixedUpdate(dt);
    this.engine.lateUpdate = (dt, alpha) => this.lateUpdate(dt, alpha);
    this.engine.render = () => this.renderer.render();
    const pauseInBackground = () => {
      if (this.state.phase === 'running') this.pause();
    };
    window.addEventListener('blur', pauseInBackground);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseInBackground();
    });
  }

  start(): void {
    this.tunnel.init();
    this.input.attach((a) => this.onAction(a));
    this.engine.start();
    this.hud.show();
    this.showMenu();
    this.player.resetForRun(12);
    this.previousTunnelAngle = 0;
    this.camera.snapToPlayer();
  }

  private showMenu(): void {
    this.state.phase = 'menu';
    this.hud.showBanner(
      '空隙疾跑',
      `<p>向前奔跑，观察空洞，跳跃并旋转隧道，坚持更久。</p>
       <p style="opacity:.6;font-size:14px;margin-top:10px">← / → 切换跑道 &nbsp;·&nbsp; 边缘继续按：翻面 · 反方向可立即翻回<br/>触屏点击下方按钮；键盘 SPACE 跳跃 · ESC 暂停</p>`,
      '开始',
      () => this.beginRun(),
    );
  }

  private beginRun(): void {
    this.state.reset();
    this.state.phase = 'running';
    this.tunnel.currentFace = 0;
    this.rotator.reset(0, 0);
    this.tunnel.setRotationZ(0);
    this.input.unlock();
    this.player.resetForRun(12);
    this.previousTunnelAngle = 0;
    this.camera.snapToPlayer();
    this.tunnel.init();
    this.bus.emit('game.start', {});
  }

  private onAction(a: import('../engine/Input').ActionType): void {
    if (a === 'pause') {
      if (this.state.phase === 'running') this.pause();
      else if (this.state.phase === 'paused') this.resume();
      return;
    }
    if (this.state.phase !== 'running') return;

    switch (a) {
      case 'left':
        this.tryMove(-1);
        break;
      case 'right':
        this.tryMove(1);
        break;
      case 'jump':
        this.player.jump();
        this.bus.emit('player.jump', {});
        break;
    }
  }

  private tryMove(dir: -1 | 1): void {
    const lane = this.player.lane;
    if (dir === -1) {
      if (lane > 0) this.player.trySetLane((lane - 1) as LaneIndex);
      else this.beginRotation(-1);
    } else {
      if (lane < 2) this.player.trySetLane((lane + 1) as LaneIndex);
      else this.beginRotation(1);
    }
  }

  private beginRotation(dir: -1 | 1): void {
    const cur = this.tunnel.currentFace;
    const target = ((cur + (dir === -1 ? 1 : 3)) % 4) as FaceIndex;
    const deltaAngle = dir === -1 ? -Math.PI / 2 : Math.PI / 2;
    const newLane: LaneIndex = dir === -1 ? 2 : 0;
    this.rotator.startRotation(target, deltaAngle);
    this.tunnel.currentFace = target;
    this.player.setSurfaceState(target, newLane);
    this.syncRotationVisuals();
    this.bus.emit('tunnel.rotated', { direction: dir, newFace: target });
  }

  private pause(): void {
    this.state.phase = 'paused';
    this.bus.emit('game.pause', { paused: true });
    this.hud.showBanner('已暂停', '先缓一口气。', '继续', () => this.resume());
  }

  private resume(): void {
    this.state.phase = 'running';
    this.bus.emit('game.pause', { paused: false });
    this.hud.hideBanner();
  }

  private gameOver(reason: string): void {
    this.state.phase = 'gameover';
    this.state.bestDistance = Math.max(this.state.bestDistance, this.state.distance);
    this.bus.emit('game.over', { distance: this.state.distance });
    this.hud.showBanner(
      '游戏结束',
      `<p>${reason}</p>
       <p>距离 <strong>${this.state.distance.toFixed(0)}m</strong></p>
       <p style="opacity:.6">最佳：${this.state.bestDistance.toFixed(0)}m</p>`,
      '再来一局',
      () => this.beginRun(),
    );
  }

  private beginFallout(): void {
    this.state.phase = 'falling';
    this.input.lock();
    this.player.velocityY = -2;
    this.player.isGrounded = false;
    this.bus.emit('player.fallout', {});
  }

  private fixedUpdate(dt: number): void {
    this.player.capturePreviousPosition();
    this.previousTunnelAngle = this.rotator.getAngle();
    if (this.state.phase === 'falling') {
      if (this.player.fall(dt)) {
        this.input.unlock();
        this.gameOver('你掉出了隧道。');
      }
      return;
    }
    if (this.state.phase === 'menu') return;
    if (this.state.phase !== 'running') return;
    this.state.elapsed += dt;

    const accelProgress = clamp(this.state.elapsed / CONFIG.player.accelDuration, 0, 1);
    const speedTarget = lerp(
      CONFIG.player.startSpeed,
      CONFIG.player.maxSpeed,
      easeOutCubic(accelProgress),
    );
    this.player.setSpeed(speedTarget);

    this.player.update(dt);
    const advanceFactor = this.rotator.isActive() ? CONFIG.camera.rotateSlowFactor : 1;
    this.player.advance(dt * advanceFactor);
    this.rotator.update(dt);
    this.syncRotationVisuals();

    const rebaseShift = this.tunnel.maybeRebase(this.player);
    if (rebaseShift !== 0) {
      this.camera.shiftZ(rebaseShift);
    }
    const playerZ = this.player.worldZ();
    this.state.distance = playerZ + this.tunnel.worldOffsetZ;
    this.tunnel.update(playerZ, this.state.difficulty());

    const ps: PlayerStateForCollision = {
      faceIndex: this.player.face,
      lane: this.player.lane,
      zWorld: playerZ,
      isAirborne: !this.player.isGrounded,
      localY: this.player.localY,
    };

    if (checkGap(this.tunnel.visibleGaps(), ps)) {
      this.beginFallout();
    }
  }

  private lateUpdate(dt: number, alpha: number): void {
    const angle = lerp(this.previousTunnelAngle, this.rotator.getAngle(), alpha);
    this.player.interpolatePosition(alpha, angle);
    this.tunnel.setRotationZ(angle);
    if (this.state.phase === 'running') this.player.updateAnimation(dt);
    else if (this.state.phase === 'menu') this.player.updateIdle(dt);
    this.camera.update(dt);
    this.hud.setStats(this.state.distance);
  }

  private syncRotationVisuals(): void {
    const angle = this.rotator.getAngle();
    this.tunnel.setRotationZ(angle);
    this.player.setSurfaceAngle(angle, this.rotator.isActive());
  }
}
