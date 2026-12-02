import * as THREE from 'three';
import { CONFIG, type FaceIndex, type LaneIndex } from '../../config';
import type { ChunkData, LaneMask } from './ChunkGenerator';

export interface GapInstance {
  face: FaceIndex;
  laneMask: LaneMask;
  zStart: number;
  zEnd: number;
}

export class TunnelChunk {
  readonly group: THREE.Group;
  zStart = 0;
  zEnd = 0;
  gaps: GapInstance[] = [];

  private static readonly WALL_MATERIAL = new THREE.MeshLambertMaterial({
    color: 0x909090,
  });
  private wallMesh: THREE.Mesh | null = null;

  constructor() {
    this.group = new THREE.Group();
  }

  applyData(data: ChunkData): void {
    this.reset();
    this.zStart = data.zStart;
    this.zEnd = data.zStart + data.length;
    this.group.position.z = data.zStart;
    this.gaps = data.gaps.map(g => ({
      face: g.face,
      laneMask: g.laneMask,
      zStart: this.zStart + g.zStart,
      zEnd: this.zStart + g.zEnd,
    }));

    const positions: number[] = [];
    const normals: number[] = [];
    const thickness = 0.16;
    const half = CONFIG.tunnel.size / 2;
    const addWall = (face: FaceIndex, lane: LaneIndex, start: number, end: number): void => {
      if (end <= start) return;
      const { min, max } = laneBounds(lane);
      // 厚度向隧道外延伸，内表面和原来的跑道、碰撞坐标保持一致。
      const box = new THREE.BoxGeometry(max - min, thickness, end - start);
      box.translate((min + max) / 2, -half - thickness / 2, (start + end) / 2);
      box.rotateZ(face * Math.PI / 2);
      const triangles = box.toNonIndexed();
      positions.push(...triangles.getAttribute('position').array);
      normals.push(...triangles.getAttribute('normal').array);
      triangles.dispose();
      box.dispose();
    };

    for (const face of [0, 1, 2, 3] as const) {
      for (const lane of [0, 1, 2] as const) {
        const holes = data.gaps.filter(g => g.face === face && g.laneMask[lane])
          .sort((a, b) => a.zStart - b.zStart);
        let cursor = 0;
        for (const hole of holes) {
          const start = Math.max(0, Math.min(data.length, hole.zStart));
          const end = Math.max(start, Math.min(data.length, hole.zEnd));
          addWall(face, lane, cursor, start);
          cursor = Math.max(cursor, end);
        }
        addWall(face, lane, cursor, data.length);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    this.wallMesh = new THREE.Mesh(geometry, TunnelChunk.WALL_MATERIAL);
    this.wallMesh.name = 'TunnelWallsWithOpenings';
    this.group.add(this.wallMesh);
  }

  reset(): void {
    if (this.wallMesh) {
      this.group.remove(this.wallMesh);
      this.wallMesh.geometry.dispose();
      this.wallMesh = null;
    }
    this.gaps = [];
  }

  shiftZ(shift: number): void {
    this.zStart += shift;
    this.zEnd += shift;
    this.group.position.z += shift;
    for (const g of this.gaps) {
      g.zStart += shift;
      g.zEnd += shift;
    }
  }
}

export function lanePosition(face: FaceIndex, lane: LaneIndex): { x: number; y: number } {
  return surfacePosition(face, CONFIG.tunnel.laneOffsets[lane]);
}

function surfacePosition(face: FaceIndex, lateralOffset: number): { x: number; y: number } {
  const half = CONFIG.tunnel.size / 2;
  switch (face) {
    case 0:
      return { x: lateralOffset, y: -half };
    case 1:
      return { x: half, y: lateralOffset };
    case 2:
      return { x: -lateralOffset, y: half };
    case 3:
      return { x: -half, y: -lateralOffset };
  }
}

function laneDividerPositions(): number[] {
  const orderedOffsets = [...CONFIG.tunnel.laneOffsets].sort((a, b) => a - b);
  const dividers: number[] = [];
  for (let i = 0; i < orderedOffsets.length - 1; i++) {
    dividers.push((orderedOffsets[i]! + orderedOffsets[i + 1]!) * 0.5);
  }
  return dividers;
}

function laneBounds(lane: LaneIndex): { min: number; max: number } {
  const half = CONFIG.tunnel.size / 2;
  const orderedLanes = ([0, 1, 2] as LaneIndex[]).sort(
    (a, b) => CONFIG.tunnel.laneOffsets[a] - CONFIG.tunnel.laneOffsets[b],
  );
  const laneOrder = orderedLanes.indexOf(lane);
  const boundaries = [-half, ...laneDividerPositions(), half];
  return {
    min: boundaries[laneOrder]!,
    max: boundaries[laneOrder + 1]!,
  };
}
