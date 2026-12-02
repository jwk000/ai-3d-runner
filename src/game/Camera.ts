import * as THREE from 'three';
import { CONFIG } from '../config';
import { damp } from '../util/math';

export class FollowCamera {
  private current = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private playerWorld = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera, private playerRoot: THREE.Object3D) {
    this.snapToPlayer();
    // 镜头保持世界竖直，跟随角色插值后的显示位置。
    camera.up.set(0, 1, 0);
    camera.position.copy(this.current);
    camera.lookAt(this.currentLook);
  }

  snapToPlayer(): void {
    const [ox, oy, oz] = CONFIG.camera.offset;
    const [lx, ly, lz] = CONFIG.camera.lookAtOffset;

    this.playerRoot.getWorldPosition(this.playerWorld);
    this.current.set(this.playerWorld.x + ox, this.playerWorld.y + oy, this.playerWorld.z + oz);
    this.currentLook.set(this.playerWorld.x + lx, this.playerWorld.y + ly, this.playerWorld.z + lz);
    this.camera.position.copy(this.current);
    this.camera.lookAt(this.currentLook);
  }

  shiftZ(shift: number): void {
    this.current.z += shift;
    this.currentLook.z += shift;
    this.camera.position.z += shift;
  }

  update(dt: number): void {
    const [ox, oy, oz] = CONFIG.camera.offset;
    const [lx, ly, lz] = CONFIG.camera.lookAtOffset;

    this.playerRoot.getWorldPosition(this.playerWorld);

    const targetX = this.playerWorld.x + ox;
    const targetY = this.playerWorld.y + oy;
    const targetZ = this.playerWorld.z + oz;

    this.current.x = damp(this.current.x, targetX, CONFIG.camera.posDamp, dt);
    this.current.y = damp(this.current.y, targetY, CONFIG.camera.posDamp, dt);
    // 前进轴保持固定跟随距离，避免帧时长变化造成角色前后颤动。
    this.current.z = targetZ;

    const lookTargetX = this.playerWorld.x + lx;
    const lookTargetY = this.playerWorld.y + ly;
    const lookTargetZ = this.playerWorld.z + lz;

    this.currentLook.x = damp(this.currentLook.x, lookTargetX, CONFIG.camera.lookDamp, dt);
    this.currentLook.y = damp(this.currentLook.y, lookTargetY, CONFIG.camera.lookDamp, dt);
    this.currentLook.z = lookTargetZ;

    this.camera.position.copy(this.current);
    this.camera.lookAt(this.currentLook);
  }
}
