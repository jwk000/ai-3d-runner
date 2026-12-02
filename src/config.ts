export const CONFIG = {
  tunnel: {
    // 方形隧道的边长
    size: 9,
    // 当前地面上的跑道数量
    laneCount: 3,
    // 三条跑道相对中心线的横向偏移
    laneOffsets: [3, 0, -3] as const,
    // 单个隧道分块的长度
    chunkLength: 34,
    // 玩家前方预生成的分块数量
    chunksAhead: 6,
    // 玩家后方保留的分块数量
    chunksBehind: 1,
  },
  player: {
    // 开局前进速度
    startSpeed: 0,
    // 允许达到的最大速度
    maxSpeed: 24,
    // 从静止加速到最大速度所需时长（秒）
    accelDuration: 5,
    // 切换跑道的目标时长
    laneSwitchTime: 0.15,
    // 理想跳跃高度
    jumpHeight: 1.5,
    // 上升阶段重力
    jumpGravityUp: 38.4,
    // 下落阶段重力
    jumpGravityDown: 52,
    // 角色碰撞宽度
    width: 0.22,
    // 角色碰撞高度
    height: 0.6,
    // 角色碰撞深度
    depth: 0.15,
  },
  camera: {
    // 相机相对玩家的跟随偏移
    offset: [0, 2.8, -4.0] as [number, number, number],
    // 相机观察目标相对玩家的前方偏移
    lookAtOffset: [0, 0.3, 10] as [number, number, number],
    // 相机位置阻尼
    posDamp: 12,
    // 相机朝向阻尼
    lookDamp: 18,
    // 翻面旋转持续时间
    rotateDuration: 0.8,
    // 翻面时的时间减速系数
    rotateSlowFactor: 0.5,
    // 常规视角 FOV
    fovNormal: 74,
    // 速度强化时的 FOV
    fovBoost: 86,
  },
} as const;

export type FaceIndex = 0 | 1 | 2 | 3;
export type LaneIndex = 0 | 1 | 2;
