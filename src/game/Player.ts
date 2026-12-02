import * as THREE from 'three';
import { CONFIG, type FaceIndex, type LaneIndex } from '../config';
import { clamp, damp, lerp } from '../util/math';
import { PlayerModel } from './PlayerModel';

export class Player {
  readonly root: THREE.Group;
  readonly visualRoot: THREE.Group;

  speed: number;
  face: FaceIndex = 0;
  lane: LaneIndex = 1;
  laneTargetX: number;
  laneCurrentX: number;
  isGrounded = true;
  velocityY = 0;
  localY: number;
  tiltZ = 0;

  private rotating = false;
  private visualSurfaceAngle = 0;
  private fallAngle = 0;
  private runPhase = 0;
  private idleTime = 0;
  private surfaceAngle = 0;
  private model: PlayerModel;

  private readonly previousPosition = new THREE.Vector3();
  private readonly surfaceBase = CONFIG.tunnel.size / 2;

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PlayerRoot';

    this.model = new PlayerModel();
    this.visualRoot = this.model.root;
    this.root.add(this.visualRoot);

    this.speed = CONFIG.player.startSpeed;
    this.laneTargetX = CONFIG.tunnel.laneOffsets[this.lane];
    this.laneCurrentX = this.laneTargetX;

    this.localY = 0;
  }

  setLaneInstant(lane: LaneIndex): void {
    this.lane = lane;
    this.laneTargetX = CONFIG.tunnel.laneOffsets[lane];
    this.laneCurrentX = this.laneTargetX;
    this.applySurfaceTransform();
  }

  setSurfaceState(face: FaceIndex, lane: LaneIndex): void {
    this.face = face;
    this.lane = lane;
    this.laneTargetX = CONFIG.tunnel.laneOffsets[lane];
    this.laneCurrentX = this.laneTargetX;
    this.applySurfaceTransform();
    // 跨面立即落在新面，不能从旧面插值穿过隧道内侧。
    this.capturePreviousPosition();
    this.visualRoot.position.set(0, 0, 0);
  }

  trySetLane(lane: LaneIndex): void {
    this.lane = lane;
    this.laneTargetX = CONFIG.tunnel.laneOffsets[lane];
  }

  setFaceInstant(face: FaceIndex): void {
    this.face = face;
    this.applySurfaceTransform();
  }

  setSurfaceAngle(angle: number, rotating = false): void {
    this.surfaceAngle = angle;
    this.rotating = rotating;
    this.applySurfaceTransform();
  }

  resetForRun(z: number): void {
    this.root.position.z = z;
    this.idleTime = 0;
    this.runPhase = 0;
    this.localY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.rotating = false;
    this.visualSurfaceAngle = 0;
    this.fallAngle = 0;
    this.tiltZ = 0;
    this.visualRoot.rotation.set(0, 0, 0);
    this.model.reset();
    this.setSurfaceAngle(0);
    this.setFaceInstant(0);
    this.setLaneInstant(1);
    this.setSpeed(CONFIG.player.startSpeed);
    this.visualRoot.position.set(0, 0, 0);
    this.capturePreviousPosition();
  }

  /** 菜单待机动作，只有视觉层在动，不推进游戏状态 */
  updateIdle(dt: number): void {
    this.idleTime += dt;
    this.model.updateIdle(dt, this.idleTime);
  }

  jump(): void {
    if (!this.isGrounded) return;
    const { jumpHeight, jumpGravityUp } = CONFIG.player;
    this.velocityY = Math.sqrt(2 * jumpGravityUp * jumpHeight);
    this.isGrounded = false;
  }

  fall(dt: number): boolean {
    this.velocityY -= CONFIG.player.jumpGravityDown * dt;
    this.localY += this.velocityY * dt;
    this.applySurfaceTransform();
    this.fallAngle += dt * 3.6;
    this.visualRoot.rotation.x = lerp(this.visualRoot.rotation.x, -0.75, 0.08);
    return this.localY <= -CONFIG.tunnel.size * 0.65;
  }

  update(dt: number): void {
    this.laneCurrentX = damp(this.laneCurrentX, this.laneTargetX, 14, dt);

    if (!this.isGrounded) {
      const gravity = this.velocityY > 0 ? CONFIG.player.jumpGravityUp : CONFIG.player.jumpGravityDown;
      this.velocityY -= gravity * dt;
      this.localY += this.velocityY * dt;
      if (this.localY <= 0) {
        this.localY = 0;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    }

    this.applySurfaceTransform();
  }

  /** 姿态和切道倾斜都按渲染帧推进。 */
  updateAnimation(dt: number): void {
    const targetTilt = (this.laneTargetX - this.laneCurrentX) * -0.18;
    this.tiltZ = damp(this.tiltZ, targetTilt, 12, dt);
    this.visualRoot.rotation.z = this.visualSurfaceAngle + this.tiltZ + this.fallAngle;

    const phaseRate = (8.2 + this.speed * 0.32) * (this.isGrounded ? 1 : 0.32);
    this.runPhase += dt * phaseRate;

    this.model.updatePose(dt, {
      runPhase: this.runPhase,
      speedNorm: clamp(this.speed / Math.max(CONFIG.player.maxSpeed, 0.001), 0, 1),
      grounded: this.isGrounded,
      verticalVelocity: this.velocityY,
      rotationLocked: this.rotating,
    });
  }

  capturePreviousPosition(): void {
    this.previousPosition.copy(this.root.position);
  }

  /** 只插值显示位置，碰撞和关卡逻辑继续读取固定步长的位置。 */
  interpolatePosition(alpha: number, surfaceAngle = this.surfaceAngle): void {
    this.visualSurfaceAngle = this.face * Math.PI / 2 + surfaceAngle;
    this.visualRoot.rotation.z = this.visualSurfaceAngle + this.tiltZ + this.fallAngle;
    this.visualRoot.position.lerpVectors(this.previousPosition, this.root.position, alpha)
      .sub(this.root.position);
  }

  shiftZ(shift: number): void {
    this.root.position.z += shift;
    this.previousPosition.z += shift;
  }

  worldZ(): number {
    return this.root.position.z;
  }

  advance(dt: number): void {
    this.root.position.z += this.speed * dt;
  }

  setSpeed(s: number): void {
    this.speed = clamp(s, 0, CONFIG.player.maxSpeed);
  }

  private applySurfaceTransform(): void {
    const half = this.surfaceBase;
    let localX: number;
    let localY: number;
    switch (this.face) {
      case 0:
        localX = this.laneCurrentX;
        localY = -half + this.localY;
        break;
      case 1:
        localX = half - this.localY;
        localY = this.laneCurrentX;
        break;
      case 2:
        localX = -this.laneCurrentX;
        localY = half - this.localY;
        break;
      case 3:
        localX = -half + this.localY;
        localY = -this.laneCurrentX;
        break;
    }

    const c = Math.cos(this.surfaceAngle);
    const s = Math.sin(this.surfaceAngle);
    this.root.position.x = localX * c - localY * s;
    this.root.position.y = localX * s + localY * c;
  }
}
