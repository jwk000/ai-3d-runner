import * as THREE from 'three';
import { clamp, damp, lerp } from '../util/math';

export interface PlayerPoseInput {
  runPhase: number;
  speedNorm: number;
  grounded: boolean;
  verticalVelocity: number;
  rotationLocked: boolean;
}

/** 薄荷奶油兔：一体蛋形身体，面朝 +Z，脚底位于 y=0。 */
export class PlayerModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly arms: THREE.Group[] = [];
  private readonly feet: THREE.Group[] = [];
  private readonly ears: THREE.Group[] = [];
  private airBlend = 0;
  private lean = 0;

  constructor() {
    this.root.name = 'PlayerModel';
    this.body.name = 'PlayerBody';
    this.body.position.y = 0.82;
    this.root.add(this.body);

    const material = (color: number, roughness = 0.55): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
    const mint = material(0x79d9bd);
    const cream = material(0xffedce);
    const pink = material(0xffaaa9);
    const peach = material(0xffbb94);
    const dark = material(0x393344, 0.36);
    const white = material(0xffffff, 0.3);
    const yellow = material(0xffdb75);
    const sphere = new THREE.SphereGeometry(1, 32, 24);
    const oval = (
      parent: THREE.Object3D, name: string, mat: THREE.Material,
      position: [number, number, number], scale: [number, number, number],
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(sphere, mat);
      mesh.name = name;
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      parent.add(mesh);
      return mesh;
    };

    const egg = sphere.clone();
    const vertices = egg.attributes.position;
    for (let i = 0; i < vertices.count; i += 1) {
      const y = vertices.getY(i);
      const taper = 1 - y * 0.12;
      vertices.setXYZ(i, vertices.getX(i) * taper, y, vertices.getZ(i) * taper);
    }
    egg.computeVertexNormals();
    const shell = new THREE.Mesh(egg, mint);
    shell.name = 'PlayerHead';
    shell.scale.set(0.53, 0.60, 0.44);
    this.body.add(shell);

    // 脸嵌入头套，五官用立体小几何体，远处仍能看清。
    oval(this.body, 'CreamFace', cream, [0, 0.06, 0.375], [0.415, 0.405, 0.145]);
    for (const side of [-1, 1]) {
      oval(this.body, 'Eye', dark, [side * 0.135, 0.12, 0.511], [0.035, 0.053, 0.02]);
      oval(this.body, 'EyeHighlight', white, [side * 0.135 - 0.009, 0.139, 0.529], [0.01, 0.013, 0.005]);
      const blush = oval(this.body, 'Blush', pink, [side * 0.26, -0.003, 0.48], [0.069, 0.037, 0.012]);
      blush.rotation.y = side * 0.28;
    }
    const smile = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, 0.005, 0.522),
      new THREE.Vector3(0, -0.022, 0.524),
      new THREE.Vector3(0.046, 0.005, 0.522),
    ]);
    this.body.add(new THREE.Mesh(new THREE.TubeGeometry(smile, 16, 0.009, 8, false), dark));
    oval(this.body, 'CreamBelly', cream, [0, -0.35, 0.32], [0.23, 0.135, 0.065]);

    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.name = side < 0 ? 'BunnyEarL' : 'BunnyEarR';
      ear.position.set(side * 0.25, 0.49, 0);
      this.body.add(ear);
      oval(ear, 'Ear', mint, [0, 0.145, 0], [0.115, 0.22, 0.095]);
      oval(ear, 'InnerEar', pink, [0, 0.16, 0.079], [0.058, 0.135, 0.023]);
      this.ears.push(ear);

      const arm = new THREE.Group();
      arm.name = side < 0 ? 'PlayerArmL' : 'PlayerArmR';
      arm.position.set(side * 0.48, -0.09, 0);
      this.body.add(arm);
      oval(arm, 'Sleeve', mint, [side * 0.05, -0.065, 0], [0.13, 0.17, 0.135]);
      oval(arm, 'Mitten', cream, [side * 0.075, -0.19, 0.025], [0.115, 0.12, 0.12]);
      this.arms.push(arm);

      const foot = new THREE.Group();
      foot.name = side < 0 ? 'PlayerFootL' : 'PlayerFootR';
      foot.position.set(side * 0.235, 0, 0.035);
      this.root.add(foot);
      oval(foot, 'LittleLeg', cream, [0, 0.24, 0], [0.09, 0.17, 0.09]);
      oval(foot, 'CandyShoe', peach, [0, 0.12, 0.055], [0.16, 0.12, 0.215]);
      oval(foot, 'ShoeTop', cream, [0, 0.205, 0.075], [0.088, 0.028, 0.1]);
      this.feet.push(foot);
    }

    // 游戏镜头主要看后背，用桃色背包和立体星星保留辨识度。
    for (const side of [-1, 1]) {
      const strap = oval(this.body, 'BackpackStrap', cream,
        [side * 0.20, -0.01, -0.405], [0.045, 0.33, 0.055]);
      strap.rotation.z = side * -0.13;
    }
    oval(this.body, 'PeachBackpack', peach, [0, -0.10, -0.43], [0.295, 0.29, 0.14]);
    oval(this.body, 'BackpackPocket', pink, [0, -0.21, -0.535], [0.22, 0.13, 0.06]);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const angle = Math.PI / 2 + i * Math.PI / 5;
      const radius = i % 2 === 0 ? 0.12 : 0.058;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    star.closePath();
    const badge = new THREE.Mesh(new THREE.ExtrudeGeometry(star, {
      depth: 0.015, bevelEnabled: true, bevelThickness: 0.012,
      bevelSize: 0.012, bevelSegments: 3, steps: 1,
    }), yellow);
    badge.name = 'BackpackStar';
    badge.rotation.y = Math.PI;
    badge.position.set(0, -0.04, -0.566);
    this.body.add(badge);
    oval(this.body, 'BunnyTail', cream, [0, -0.43, -0.37], [0.105, 0.10, 0.095]);
    this.reset();
  }

  updatePose(dt: number, input: PlayerPoseInput): void {
    const { runPhase: p, speedNorm, grounded, verticalVelocity, rotationLocked } = input;
    this.airBlend = damp(this.airBlend, grounded ? 0 : 1, 12, dt);
    this.lean = damp(this.lean, rotationLocked ? -0.04 : 0.12 + speedNorm * 0.10, 10, dt);
    const air = this.airBlend;
    const stride = Math.sin(p);
    const bounce = (1 - Math.cos(2 * p)) * 0.5;
    const tuck = clamp(verticalVelocity / 7, 0, 1);
    this.body.position.y = 0.82 + lerp(bounce * 0.018, 0.035, air);
    this.body.rotation.set(this.lean, stride * 0.045 * (1 - air), stride * 0.018 * (1 - air));
    this.body.scale.set(1, 1, 1);

    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? -1 : 1;
      const phase = p + i * Math.PI;
      const swing = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase)) ** 2;
      const foot = this.feet[i]!;
      foot.position.y = lerp(lift * 0.26, 0.10 + tuck * 0.10, air);
      foot.position.z = 0.035 + lerp(swing * 0.32, -0.06 - tuck * 0.07, air);
      foot.rotation.x = lerp(-lift * 0.42, -tuck * 0.3, air);
      this.arms[i]!.rotation.set(
        lerp(swing * 1.15, -0.45 - tuck * 0.35, air), 0,
        side * (0.12 + air * 0.52 + (rotationLocked ? 0.38 : 0)),
      );
      this.ears[i]!.rotation.set(
        Math.sin(p - i * 0.5) * 0.055 - air * tuck * 0.18,
        0, side * 0.20 + stride * 0.025,
      );
    }
  }

  updateIdle(_dt: number, t: number): void {
    const breathe = Math.sin(t * 2);
    const sway = Math.sin(t * 1.3);
    this.body.position.y = 0.82 + breathe * 0.012;
    this.body.scale.set(1 - breathe * 0.008, 1 + breathe * 0.012, 1 - breathe * 0.008);
    this.body.rotation.set(0, sway * 0.055, sway * 0.025);
    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? -1 : 1;
      this.arms[i]!.rotation.set(breathe * 0.04, 0, side * (0.12 + breathe * 0.025));
      this.ears[i]!.rotation.set(breathe * 0.035, 0, side * 0.20 + sway * 0.035);
    }
  }

  reset(): void {
    this.airBlend = 0;
    this.lean = 0;
    for (const foot of this.feet) {
      foot.position.y = 0;
      foot.position.z = 0.035;
      foot.rotation.set(0, 0, 0);
    }
    this.updateIdle(0, 0);
  }

}
