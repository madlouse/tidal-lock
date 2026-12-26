# 潮汐禁区 · TIDAL LOCK

[正式站点](https://tidal-lock.vercel.app/) · [产品需求](docs/01-prd.md) · [行动剧本](docs/06-encounter.md) · [交互设计](docs/02-ux.md) · [技术选型](docs/03-architecture.md) · [工作项](docs/04-issues.md) · [GitHub Issues](https://github.com/madlouse/tidal-lock/issues) · [本轮验收](docs/07-verification.md) · [首版记录](docs/05-validation.md)

三分钟一局的中文第一人称 3D 网页游戏。你可以独自对付六名守卫，也可以邀请一位朋友从对岸进入同一个封锁港，竞争物资和撤离机会。美术、地图、装备与界面采用独立设计。

主分支与正式站点分别发布。体验本轮的三维装备和守卫合围，可按下文在本机运行。正式站点的版本见[本轮记录](docs/07-verification.md)。

## 看装备，认出对手

从大厅进入装备检视。点选回收员、港区守卫或 AR-30，拖动旋转，滚轮或加减键缩放。人物可以举枪，三项都能换弹。回收员用橙色袖带、折起的双目镜和琥珀风镜。守卫用红色袖带、盔前摄像头和冷色风镜。实际交战中先看袖带和头盔轮廓。

| 回收员 | 港区守卫 |
|---|---|
| ![回收员侧前方](docs/media/operator.png) | ![守卫侧前方](docs/media/guard.png) |

[11 秒动作预演](docs/media/action.mp4) · [三面合围](docs/media/formation.mp4) · [逐帧复盘](docs/06-encounter.md#拖动录像检查六个时刻) · [近身交会与开火](docs/media/passing.mp4) · [枪械侧面](docs/media/carbine.png) · [Blender 工程](artwork/rig/Tidal-Lock.blend) · [制作与重建](artwork/rig/README.md)

## 第一局怎么打

1. 选单人行动后开始。出生点左下方有一只橙色箱子，原地长按 E 一秒搜索。
2. 正前方是守卫，瞄准后短点射。沿主路冲过港区最快，侧翼的箱子和守卫身上更容易搜到稀有物资。右上角可以看背包。
3. 看左上角地图和顶部绿色方向箭头。携带至少一件物品，在对岸绿色圈内停留三秒即可带回仓库。离开圆圈会重新计时。阵亡、超时、掉线或主动放弃都会失去本局未带出的物品。
4. 选在线对战 → 进入房间 → 创建房间，把六位码分享给一位朋友。朋友在相同页面输入房间码加入。可等待 90 秒，满员并完成装载后开始。前五秒真人之间无法互相造成伤害，之后可以互相击倒。任何持码人都可能先加入，请只发给对手。

| 操作 | 键盘鼠标 | 触屏 |
|---|---|---|
| 移动与冲刺 | WASD、Shift | 左摇杆，推到边缘冲刺 |
| 转向 | 点击战场锁定鼠标，也可用方向键或按住拖动 | 右半屏滑动 |
| 开火、瞄准 | 左键或空格射击，按住右键开镜 | 右侧靶心、瞄具键 |
| 搜索 | 长按 E | 长按开箱键 |
| 换弹、治疗 | R、Q | 回转箭头、医疗图标 |
| 查看背包、菜单 | Tab、Esc | 右上角背包、暂停按钮 |

守卫会主动呼援，在主路压近，沿两侧寻找能看到你的位置。右侧警报显示呼援、锁定人数变化和附近脚步方向。左上角只标出正看见你的守卫。躲进箱巷后停止开火，有机会甩开搜查。守卫两发点射之间会变换位置，换弹时可能退入遮挡。想体验合围，可以先搜近箱，留在出生点观察第一名哨兵的变化。

推荐带 WebGL 2 的桌面浏览器，手机建议横屏。锁定鼠标后浏览器可能先接收 Esc。画质默认为自动，也可手动选精细或节能。在线菜单不会暂停服务器。仓库、最近 30 场与设置保存在此站点的当前浏览器中，清除站点数据会清空记录。

## 单文件离线版

本地浏览器允许打开 HTML 文件时，可用支持 WebGL 2 的浏览器打开 Tidal-Lock.html。单人行动可断网运行，在线对战会提供正式站点的链接。本地文件与 https 站点的存档相互独立，浏览器可能限制本地文件存储。需要重新打包时在源码根目录执行以下命令。

```sh
npm ci
node scripts/standalone.mjs
node scripts/verify-offline.mjs
```

生成文件位于 `dist-offline/Tidal-Lock.html`。验证脚本需要下文所述的 Chromium，使用断网的独立浏览器上下文。

浏览器限制直接打开 HTML 时，可把 [本机启动脚本](scripts/serve-offline.mjs) 放到单文件旁边。已解压离线包的用户可在该目录直接运行 `node serve-offline.mjs`。从源码打包时，在项目根目录执行以下命令。

```sh
cp scripts/serve-offline.mjs dist-offline/
node dist-offline/serve-offline.mjs
```

在同一台电脑上访问 http://127.0.0.1:37658/ 即可进入单人版。无需互联网或额外依赖，脚本只提供同目录的游戏 HTML。按 Ctrl+C 结束服务。端口冲突时可在命令末尾添加 `0`，再打开终端打印的地址。浏览器按地址和端口分别保存进度。

## 本地运行

需要 Node.js 22.12 或更高版本，验证版本为 24。项目使用 ES Modules，需从 HTTP 服务进入。

```sh
npm ci
npm run dev
```

打开 http://localhost:3000/ 。同一台电脑的两种浏览器或两个独立浏览器上下文可测试双人模式。开发和预览服务器都附带 /api/ws，默认监听 0.0.0.0 的 3000 端口。浏览器存档按来源隔离。

```sh
npm test
npm run build
npm run preview
```

预览与开发共用端口，二选一。构建出的 dist 提供单人游戏，联机还需 api/ws.js 和 server/rooms.js。部署时上传源项目并保留 vercel.json，使用 Vite 框架和支持 WebSocket 的 Vercel Fluid Compute。函数配置为 300 秒。Vercel 生产项目为 tidal-lock。当前通过文件部署，未建立 Git 自动发布。部署前保存旧版本 ID，回退时在 Deployments 恢复上一可用生产版本。房间不跨部署迁移。

## 验证与文档

Playwright 默认使用系统 Chromium 或已安装的 Playwright Chromium。缺少时先执行 `npx playwright install chromium`。本地 E2E 能自动启动开发服务器。仅对获授权的自有服务执行带 GAME_URL 的完整公网测试。它会创建短期房间，改变隔离浏览器的本机存档。

```sh
npm run e2e
node scripts/check-pursuit.mjs
node scripts/check-spacing.mjs
node scripts/check-kit.mjs
node scripts/check-gait.mjs
node scripts/check-cadence.mjs
node scripts/check-clearance.mjs
node scripts/check-clearance.mjs --near
EVIDENCE_DIR=../port node scripts/verify-scene.mjs
EVIDENCE_DIR=../combat node scripts/verify-scene.mjs --combat
EVIDENCE_DIR=../passing node scripts/verify-scene.mjs --combat --turn --passing-shot
EVIDENCE_DIR=../depth node scripts/verify-scene.mjs --backdrop
node scripts/verify-scene.mjs --audio
npm run build
EVIDENCE_DIR=../fallbacks node scripts/check-fallbacks.mjs
GAME_URL=https://tidal-lock.vercel.app EVIDENCE_DIR=../public-evidence npm run e2e
GAME_URL=https://tidal-lock.vercel.app node scripts/verify-release.mjs
```

发布复核脚本在同一版本构建后执行。它会逐文件校验首页和 dist 的所有资源，然后通过两个 WebSocket 检查开箱、房主退出和另一人带货离场。测试房间只存活于本次运行。验证脚本通过 Web Crypto 读取文件摘要，使用 HTTPS 或本机回环地址。

若要复核本机构建，可在构建后运行 `npm run preview`，另开终端执行 `GAME_URL=http://127.0.0.1:3000 npm run e2e`。Playwright 访问 localhost、127.0.0.1 和 ::1 时直接连接本机，访问公网测试地址时沿用 HTTPS_PROXY 配置。

可用 CHROMIUM_PATH 指定可执行文件，TRACE=1 在失败时留存追踪。SwiftShader 测试主要验证交互，无法由此推断独显帧率。普通机器若遇到指针锁限制，仍可用键盘转向和空格射击。

- [关卡约定](docs/level.md) 说明容器布局、可通行区域、出口和关卡观察点。
- src/map.js、src/sim.js、src/squad.js、src/routing.js 提供共用的地图、规则、协作和寻路。src/level.js 构造环境，src/models.js 加载网格，src/actors.js 和 src/kit 驱动人物、装备和动作。
- src/main.js、src/ui.js、src/profile.js 负责大厅、设置、结算和浏览器存储。src/game.js 管理一局的输入、渲染和资源释放。
- src/network.js、server/rooms.js 和 api/ws.js 实现在线房间。房间数据驻留单个实例，适合短局好友邀请。不同实例可能找不到同一个房号，重试失败可重新建房。没有断线恢复、排位、全局匹配和跨设备同步。
- scripts/issues.mjs 从工作项表读取 10 项任务。默认仅列出，指定 --apply 才在目标仓库存在且授权可写时创建缺少的 GitHub Issues。

## 素材

原始无字海报和生成说明保存在 artwork，网页只加载 public/port.webp。可从原图用 ImageMagick 的 `convert artwork/port.png -quality 89 public/port.webp` 恢复。标记和地图为项目内绘制。标题字体为 Noto Sans SC 900 四字子集，授权见 public/Noto-OFL.txt。图标来自 Lucide，三维几何、程序纹理和 Web Audio 音效可在源码中继续编辑。没有背景音乐或外部音频依赖。
