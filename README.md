# Gap Runner — 极简 3D 方形隧道跑酷

这是一个基于 **Three.js + TypeScript + Vite** 开发的极简 3D 跑酷原型。玩家会在一个持续向前延伸的四面方形隧道中自动奔跑，默认通过左右键切换跑道；当角色处于边缘跑道时，继续按外侧方向键会立即进入相邻面，并随隧道翻转 90°。翻转途中按返回方向，可立即反向翻回。

项目目标是只保留一条最小可玩的核心循环： **奔跑 → 观察前方空洞 → 切道 / 跳跃 / 边缘翻面 → 尽量跑得更远** 。

> 设计文档位于 [`doc/`](./doc/)，当前唯一有效规格是 [`doc/mini-gdd-ai-gap-only.md`](./doc/mini-gdd-ai-gap-only.md)。

## Android 下载

[下载 APK](https://github.com/jwk000/ai-3d-runner/releases/latest/download/gap-runner-android.apk) · [查看 Release](https://github.com/jwk000/ai-3d-runner/releases/latest)

用 Android 手机扫描二维码，下载并安装 **空隙疾跑** ：

[![Android APK 下载二维码](./doc/android-download-qr.png)](https://github.com/jwk000/ai-3d-runner/releases/latest/download/gap-runner-android.apk)

- 当前版本：`0.1.0`，正式签名的 Release APK，支持 Android 6.0 及以上版本。
- 横屏游玩，游戏与音频资源全部内置，可离线运行。
- 左下角 `←` / `→` 切道或翻面，右下角「跳跃」，右上角「暂停」；切到后台自动暂停。
- 首次安装时，按 Android 系统提示允许当前浏览器安装应用。
- 二维码指向最新 Release 的同名 APK，后续版本沿用此下载入口。

### 本地打包 Android

安装依赖后，使用 JDK 17 或 21、Android SDK 36 和 Build Tools 35.0.0：

```bash
pnpm install --frozen-lockfile
export JAVA_HOME="/path/to/jdk"
export ANDROID_HOME="$HOME/Library/Android/sdk"
pnpm build:android
```

脚本重新构建网页，再同步到 APK；产物为 `android/app/build/outputs/apk/release/app-release.apk`。

正式签名读取仓库外的 `~/.config/ai-3d-runner/android-signing.properties`，也可通过 `GAP_RUNNER_SIGNING_PROPERTIES` 指定路径：

```properties
storeFile=/absolute/path/to/release.jks
storePassword=your-store-password
keyAlias=gap-runner
keyPassword=your-key-password
```

首次构建须自行准备签名密钥及上述配置。发布机已有独立密钥；后续更新必须沿用同一签名，并递增 `android/app/build.gradle` 的版本号。请备份密钥与配置，不要提交到仓库。

安装到已连接的 Android 设备：

```bash
"$ANDROID_HOME/platform-tools/adb" install -r android/app/build/outputs/apk/release/app-release.apk
```

## 功能概览

- 四面方形隧道：地面 / 右墙 / 天花板 / 左墙
- 当前地面固定 3 条离散跑道
- 角色自动前进
- 单次跳跃
- 地面边缘触发 90° 翻面，支持中途反向
- 仅保留“地面空洞”这一种危险
- 灰色漫反射墙体带真实开口，透过开口可见外部星空天空盒
- 仅按距离计分
- 包含开始、暂停、失败与重开流程
- 薄荷奶油兔角色：蛋形身体、短兔耳、奶油脸、桃色鞋和星星背包
- 角色使用程序化几何和柔和材质，无外部模型或图片依赖

## 角色与贴图

角色在 `src/game/PlayerModel.ts` 中程序化搭建，没有外部模型文件：

![薄荷奶油兔跑步姿态](./doc/character/mint-bunny.jpg)

- 造型：一体蛋形身体、短手短脚、立体眼睛与腮红，背面配桃色星星小背包。
- 动作：大幅前后跨步、抬脚和摆臂，身体轻微前倾；跳跃收脚、翻面张臂、待机呼吸。
- 流畅度：视觉动作按渲染帧推进，身体采用平滑的小幅起伏，避免高频缩放和兔耳抖动。
- 显示位置：固定步长之间做帧间插值，相机跟随相同的显示位置；跑步不产生烟尘。
- 原人形角色的贴图代码及旧截图、视频保留为历史素材，当前模型不使用。

### 角色预览

启动开发服务器后访问：

```text
http://127.0.0.1:5173/?preview=character&view=front
```

可选参数：

| 参数 | 说明 |
| --- | --- |
| `view` | `front` / `back` / `side` / `face` / `three`（默认） |
| `bg` | `dark`（默认）/ `slate` / `gray` / `light` |
| `phase` | 固定跑步相位（弧度），例如 `1.9`，便于截图比对 |
| `perspective=game` | 使用实际游戏镜头观看角色大小与可读性 |
| `auto=1` | 镜头自动环绕，适合录制展示视频 |

预览页支持拖动旋转与滚轮缩放，不会启动游戏逻辑。

## 本地开发

先安装依赖：

```bash
pnpm install
```

启动开发服务器：

```bash
pnpm dev
```

默认会打开本地地址：`http://127.0.0.1:5173`

## 构建与预览

普通生产构建：

```bash
pnpm build
```

构建产物输出到：`dist/`

本地预览生产包：

```bash
pnpm preview
```

## GitHub Pages 构建与发布

这个仓库已经补充了 GitHub Pages 所需的两部分支持：

1. **Pages 专用构建脚本** ：自动使用仓库子路径 ` /ai-3d-runner/ ` 作为资源基础路径。
2. **GitHub Actions 发布工作流** ：推送到默认分支后，可以自动构建并部署 `dist/` 到 GitHub Pages。

### 本地构建 GitHub Pages 版本

如果你想先在本地验证 Pages 版本的资源路径，可以运行：

```bash
pnpm build:pages
pnpm preview:pages
```

其中：

- `build:pages` 会使用 GitHub Pages 所需的仓库子路径构建
- `preview:pages` 会先执行 `build:pages`，再启动本地预览

启动 `preview:pages` 之后，请优先打开带仓库子路径的地址，例如：

```text
http://127.0.0.1:4173/ai-3d-runner/
```

如果你只打开根路径 `/`，看到的结果可能和 GitHub Pages 的实际访问路径不一致。

### 启用自动发布

1. 将仓库推送到 GitHub。
2. 进入仓库的 **Settings → Pages** 。
3. 在 **Build and deployment** 里选择 **Source: GitHub Actions** 。
4. 确保默认分支包含本仓库中的 `.github/workflows/deploy-pages.yml`。
5. 之后每次推送到默认分支，GitHub 都会自动构建并发布站点。

发布成功后，页面地址通常是：

```text
https://jwk000.github.io/ai-3d-runner/
```

> 如果你之后修改了仓库名，需要同步更新 `vite.config.ts` 里的 `githubPagesBase`。
> 如果本地第一次安装依赖时遇到 `ERR_PNPM_IGNORED_BUILDS`，先检查仓库里的 `pnpm-workspace.yaml` 是否已经允许 `esbuild` 执行构建脚本。

## 操作方式

| 按键 | 功能 |
| --- | --- |
| `←` / `A` | 向左切道；若角色已在左边缘，则立即进入相邻面并向左翻面 |
| `→` / `D` | 向右切道；若角色已在右边缘，则立即进入相邻面并向右翻面 |
| `Space` | 跳跃 |
| `Esc` | 暂停 / 继续 |

左右键是上下文相关输入：

- 正常情况下用于切换跑道
- 在边缘跑道继续向外按，立即切换到相邻面并让隧道翻面，无需起跳
- 角色的脚底和身体朝向贴合当前面，随面一起旋转
- 翻转中方向键仍可用；从相邻面边缘按返回方向，会从当前角度立即反向翻回

## 当前玩法范围

- 四面隧道
- 三条跑道
- 自动前进
- 单次跳跃
- 边缘翻面，可立即反向
- 地面空洞
- 距离计分
- 暂停、失败、重开

## 项目结构

```text
src/
├── main.ts                     # 程序入口
├── config.ts                   # 隧道、角色、镜头等调参常量
├── engine/
│   ├── Engine.ts               # 固定步长主循环
│   ├── Renderer.ts             # Three.js 渲染包装与 WebGL 失败处理
│   └── Input.ts                # 键盘输入映射
├── game/
│   ├── Game.ts                 # 游戏流程与主玩法逻辑
│   ├── GameState.ts            # 距离、时间、阶段状态
│   ├── Player.ts               # 移动、跳跃、切道、位置插值与姿态驱动
│   ├── PlayerModel.ts          # 蛋形兔角色几何、材质与跑步姿态
│   ├── PlayerTextures.ts       # 历史人形角色贴图（当前模型不使用）
│   ├── Camera.ts               # 第三人称跟随镜头
│   ├── Collision.ts            # 空洞失败判定
│   └── Tunnel/
│       ├── TunnelManager.ts    # 隧道分块流式管理
│       ├── TunnelChunk.ts      # 隧道几何与空洞渲染
│       ├── ChunkGenerator.ts   # 极简程序化生成
│       └── Rotator.ts          # 90° 翻面逻辑
├── dev/
│   └── CharacterPreview.ts     # 角色预览模式（?preview=character）
├── ui/
│   └── HUD.ts                  # HUD、提示与横幅
└── util/
    ├── math.ts
    ├── PRNG.ts
    └── EventBus.ts

doc/
├── README.md
└── mini-gdd-ai-gap-only.md
```

## 技术栈

- **Three.js r160** ：WebGL 渲染
- **TypeScript 5.4** ：严格类型检查
- **Vite 5** ：开发服务器与生产构建
- **pnpm** ：依赖管理

## 校验状态

完成这轮改动后，建议至少验证以下命令：

```bash
pnpm typecheck
pnpm build
pnpm build:pages
```

如果你准备正式发布，再到 GitHub Actions 页面确认部署任务成功。

## 许可证

本仓库代码采用 **CC0 / Public Domain** 。
