# 潮汐禁区 · TIDAL LOCK

[正式站点](https://tidal-lock.vercel.app/) · [画质对照](https://tidal-lock.vercel.app/compare.html) · [设备试射](https://tidal-lock.vercel.app/check.html) · [对比读数](https://tidal-lock.vercel.app/devices.html) · [产品需求](docs/01-prd.md) · [行动剧本](docs/06-encounter.md) · [交互设计](docs/02-ux.md) · [技术选型](docs/03-architecture.md) · [工作项](docs/04-issues.md) · [GitHub Issues](https://github.com/madlouse/tidal-lock/issues) · [枪战设计](docs/08-combat.md) · [换防验收](docs/09-shift.md) · [设备与性能](docs/10-devices.md) · [上一版](docs/07-verification.md) · [首版记录](docs/05-validation.md)

三分钟一局的中文 3D 搜撤游戏。默认第一人称，随时切换左右越肩。你可以独自对付六名守卫，也可以邀请一位朋友从对岸进入同一个封锁港，竞争物资和撤离机会。美术、地图、装备与界面采用独立设计。

![封锁港实战，回收员从右肩视角接近首哨](docs/media/shift-boarding.jpg)

手机或 iPad 建议横屏。想先看设备能呈现多少细节，打开[同一帧画质对照](https://tidal-lock.vercel.app/compare.html)，在近身交火和越肩点射间切换，拖动分界线。连续十帧可以暂停，放大看白盔突击手的脚步。页面使用游戏实录，实时流畅度请在[本机试射](https://tidal-lock.vercel.app/check.html)中验证。

第一次玩，打开 **单人行动 → 出战配置 · 试射 → 试射 30 秒**。看左上角三个目标的生命和距离。按 F 锁定鼠标，按住右键瞄准中间的巡卫。扣下扳机才计时。近靶开始移动后按 2 换冲锋枪追枪，再按 3 用长镜找右侧披肩。试射不计战绩和物资。

[逐段看交火和复核结果](docs/09-shift.md) · [首期发布记录](https://github.com/madlouse/tidal-lock/issues/10) · [Mac mini 正式站复测](docs/11-retrospective.md#正式站复测改变了哪些结论)

[第二阶段实机验证清单](docs/10-devices.md#第二阶段实机验证清单)列出 Mac mini、手机和平板的操作顺序、判定条件和记录格式。已有 M4 上的 Chrome 自动输入记录。真人操作、听感及移动实机仍需分开验证。

## 选择交火方式

| 起始武器 | 匣内 / 备弹 | 最适合验证的手感 |
|---|---:|---|
| 1　AR-30 突击步枪 | 30 / 90 | 主路短点射，松开扳机看准星回落 |
| 2　SM-36 冲锋枪 | 36 / 108 | 追踪左侧移动靶，边走边短连射，观察远距伤害降低 |
| 3　SR-5 狙击枪 | 5 / 20 | 对准右侧远靶，等四倍分划出现再扣扳机。每次单击一发，复进后重新瞄准 |

三把枪都随身携带。局内按数字键、滚轮或点弹量区可切换，分别保留弹药。新手可选侦察熟悉路线。标准难度下先观察对手从哪一侧接近。封锁难度下主路有远程警戒，出现镜片反光和方向提示时可以横移、打断瞄准，或退到货柜后。双人房固定标准难度。

## 看装备，认出对手

在大厅打开装备检视，拖动旋转，滚轮或加减键缩放。可看五种人物和三把枪。单独检视一把枪时，点 **去配装** 可带着它进入出战配置。点保存配置后才会更换起始武器。人物可以举枪，全部八项都能演示换弹。回收员有橙色袖带、折起的双目镜和琥珀风镜。守卫统一红袖带。黑色摄像盔的巡卫负责点射，黄盔背电台的通信兵能调来额外的同伴，白盔和浅色护肩的突击手接近后连射，穿伪装披肩的狙击手守住长视线。稳定瞄准后会显示当前目标的兵种与武器。

| 回收员 · 橙色识别带 | 巡卫 · 黑盔与天线 |
|---|---|
| ![回收员侧前方](docs/media/shift-operator.png) | ![守卫侧前方](docs/media/shift-guard.png) |

| 突击手 · 浅色护肩 | 狙击手 · 伪装披肩 |
|---|---|
| ![突击手侧前方](docs/media/raider.png) | ![狙击手侧前方](docs/media/marksman.png) |
| ![SM-36 冲锋枪侧面](docs/media/sm36.png) | ![SR-5 狙击枪侧面](docs/media/sr5.png) |

**通信兵 · 黄盔与背负电台**　看到黄色呼援进度条时，进入掩体切断视线或击倒他。连续目击 1.6 秒后，他能再派一名空闲守卫到你刚才的位置。看到增援出发的提示就换个位置，绕开搜查。

![换弹中的通信兵，红臂带、宽天线和巡卫共用的 AR-30](docs/media/signal.webp)

[9 秒三人动作对照](docs/media/shift-crew.mp4) · [12 秒三面合围](docs/media/shift-formation.mp4) · [八个时刻的逐帧复盘](docs/06-encounter.md#拖动录像检查八个时刻) · [AR-30 侧面](docs/media/shift-carbine.png) · [基础人物](artwork/rig/Tidal-Lock.blend) · [换防 Blender 工程](artwork/rig/Shift.blend) · [制作与重建](artwork/rig/README.md)

## 第一局怎么打

1. 选单人行动后开始。出生点左下方有一只橙色箱子，原地长按 E 一秒搜索。
2. 用步枪瞄准正前方的守卫。先打两发，松手等准星回落。单人默认巡逻时，看箱巷两侧的动静。想练固定哨，可在出战配置取消巡逻遭遇，击倒近哨后再往左瞄准约 47 米外的通信兵。打完第二组再回正。沿主路冲过港区最快。想多拿些，可以绕去侧翼搜箱，或搜倒下的守卫。**搜完守卫背包会报警**，空闲守卫会去补防出口。右上角可以看背包。
3. 看左上角地图和顶部绿色方向箭头。携带至少一件物品，在对岸绿色圈内停留三秒即可带回仓库。离开圆圈会重新计时。阵亡、超时、掉线或主动放弃都会失去本局未带出的物品。
4. 选在线对战 → 进入房间 → 创建房间，复制邀请链接或六位码发给一位朋友。朋友点链接、确认装备，再点 **加入房间**。也能在在线对战里粘贴本站邀请或输入房间码。房主最多等候 90 秒。满员后等双方载入，各自的装载阶段会显示在屏幕上。进入战场后若还在等对手，行动倒计时会停在 03:00。前五秒真人之间无法互相造成伤害，之后可以互相击倒。任何持码人都可能先加入，请只发给对手。

| 操作 | 键盘鼠标 | 触屏 |
|---|---|---|
| 移动与冲刺 | WASD、Shift | 按左摇杆移动，推到底冲刺 |
| 转向 | 按 F 锁定鼠标，直接点左键会同时开火。也可按住右键拖动或用方向键转向 | 右半屏滑动 |
| 开火、瞄准 | 左键或空格射击，按住右键开镜 | 右侧靶心、瞄具键 |
| 切视角、换肩 | V 切换，X 换肩 | 顶部视角键，越肩时点双箭头 |
| 换枪 | 1 / 2 / 3 或滚轮 | 点击弹量区循环切换 |
| 搜索 | 长按 E | 长按开箱键 |
| 换弹、治疗 | R、Q | 回转箭头、医疗图标 |
| 切换两翼紫箱和撤离点导航 | G | 点小地图 |
| 查看背包、菜单 | Tab、Esc | 右上角背包、暂停按钮 |

**可选委托**　按 G 或点小地图，寻找东箱的引航密钥或西箱的潮汐底图。各值 6,800，开箱会报警。紫线绕过货柜，箭头指向下一处转弯，数字显示到箱子的直线距离。目标箱被打开后会恢复绿色撤离箭头。带上货，遇到挡路的集装箱时跟着绿线转弯。

**背包已满**　打开背包，点一件准备换出的货，再去搜索。只换更贵的货，每次搜完要重新选。双人局中，蓝色标记代表阵亡对手的货物。长按回收一件，松开再取，价值高的先拿，成功撤离才入库。

守卫看见你时可能用中文呼援，在主路压近，沿两侧寻找能看到你的位置。听见接应岗的回答，说明至少还有一名同伴接到了任务。单靠枪声只能引来搜查。远射擦身会让空闲哨兵朝来弹方向转身。看见后排守卫放低枪口侧移，是前排挡住了他的枪线。右侧警报显示呼援、锁定人数变化和附近脚步方向。左上角只标出正看见你的守卫。躲进箱巷后停止开火，有机会甩开搜查。巡卫和突击手可以在两轮交火之间换位，装填时会寻找能及时抵达的掩体。想体验合围，可以先搜近箱，留在出生点观察第一名哨兵的变化。

推荐带 WebGL 2 的桌面浏览器，手机建议横屏。锁定鼠标后浏览器可能先接收 Esc。画质默认为自动，也可手动选精细或节能。联机时菜单、背包和退出确认窗都会显示剩余时间和生命，对手和守卫仍在行动。在 **战绩** 中点开一局，可逐件核对带出或损失的物资、命中和头部命中数。旧版只有汇总的记录仍可查看。仓库、最近 30 场与设置保存在此站点的当前浏览器中，清除站点数据会清空记录。

## 单文件离线版

本地浏览器允许打开 HTML 文件时，可用支持 WebGL 2 的浏览器打开 Tidal-Lock.html。单人行动可断网运行，在线对战会提供正式站点的链接。本地文件与 https 站点的存档相互独立，浏览器可能限制本地文件存储。需要重新打包时在源码根目录执行以下命令。

```sh
npm ci
node scripts/standalone.mjs
node scripts/verify-offline.mjs
```

生成文件位于 `dist-offline/Tidal-Lock.html`。验证脚本通过本机回环地址装入这一份 HTML，随即停服并在独立 Chromium 上下文中断网。

浏览器限制直接打开 HTML 时，可把 [本机启动脚本](scripts/serve-offline.mjs) 放到单文件旁边。已解压离线包的用户可在该目录直接运行 `node serve-offline.mjs`。从源码打包时，在项目根目录执行以下命令。

```sh
cp scripts/serve-offline.mjs dist-offline/
node dist-offline/serve-offline.mjs
```

在同一台电脑上访问 http://127.0.0.1:37658/ 即可进入单人版。无需互联网或额外依赖，脚本只提供同目录的游戏 HTML。按 Ctrl+C 结束服务。端口冲突时可在命令末尾添加 `0`，再打开终端打印的地址。浏览器按地址和端口分别保存进度。

已下载含行动手册的玩家包时，完整解压后打开 `index.html`。浏览器限制直接打开本地文件时，在玩家包内运行 `node start-review.mjs`，打开 http://127.0.0.1:37659/ 即可选择单人、逐帧复盘、设备测试和环境短片。此脚本随玩家包提供，源码见 [手册启动脚本](scripts/start-review.mjs)。端口已占用时追加参数 `0`，使用终端打印的地址。存档按浏览器和访问地址分开保留。

### 在自己的设备上测实战

打开正式站大厅右上角的 **设置 → 本机试射 · 18 秒**，也可以[直接试射](https://tidal-lock.vercel.app/check.html)。测试页和游戏页加载同一批引擎模块、场景、人物与声音。测试大厅使用独立存档，关掉测试或返回正式大厅，原来的仓库、战绩和画质都不会变。离线包可打开 `Tidal-Lock-test.html` 或在包内运行 `node serve-offline.mjs --test`。

先选 **自动**，点 **试射采样 · 18 秒**，保持前台和窗口尺寸不变。报告中再选一档，点 **结束本轮并重测**。对照表保留相同窗口和像素比下每档最近一次完整试射的结果。中断、窗口变化或缺少有效开火画面时，不纳入对比。一次开火也没有确认时建议重测。刷新页面会清空读数，导出 JSON 只保存在本机。想自己操作，可以从测试大厅选 **本机测试 → 手动实战**，暂停看本机表现。

在普通对局中打开暂停菜单，能看到实际场景尺寸、绘制方式、最近约 5 秒的场景更新速度和单次最长间隔。这个读数用于找出刚才的卡顿。暂停和切后台的时间不计入，恢复后重新取样。

本次冻结版未内置同一构建的云端试射样本。试射后可查看本机曲线，或在读数页手动导入两份记录进行对照。[设备实测](docs/10-devices.md) 里的既有云端数据来自 Linux 软件绘制，手机和平板尺寸仅用于检查布局和输入。

自动档使用完整模型时，会随持续负载调整 3D 画面尺寸。字号、准星、命中判定和模型不变。试射中发生过调整时，报告会列出时间，跨设备对照时可拖动时间轴回看各时刻的尺寸。见[连续交火时的画质调整](docs/10-devices.md#连续交火时的画质调整)。

看清准星和动靶分别跟得上多快。**场景更新 / 秒** 只数收到新场景的回调，**界面** 统计浏览器动画回调。看 **帧间隔 P95** 判断卡顿，95% 的场景间隔不超过这个值。开火后先看弹数变化，再看对应场景的画面回执。两项都不包含屏幕本身的显示延迟。进场时间另列，从按下出发到游戏场景就绪。

建议在手机、平板和电脑上分别测。手机横屏，用双手完成换肩、开镜、射击，试一次旋转后继续操作。电脑还可以按 F 锁定鼠标。移动设备尽量保持同一浏览器、亮度和供电状态，在连续两局后再测一次。分享结果时可附设备型号、浏览器版本、读数与卡顿发生的位置。页面不会自动上传这些信息。

可在根目录用以下命令重建和检验离线测试版。

```sh
node scripts/field-probe.mjs
node scripts/verify-field-probe.mjs
```

如需测试网页上的采样、普通大厅和触屏切换，先用 `npm run build` 构建并启动预览。另一个终端执行以下命令。可选 `small`、`phone`、`tablet`、`desktop`，省略窗口参数会测试所有支持的布局。使用 WebKit 时指定 `TIDAL_BROWSER=webkit`。Firefox 只测桌面。脚本使用新浏览器上下文，通过公开界面进入试射，检查存档、导出、横竖屏、换肩和狙击。触控和尺寸是模拟的，性能数据属于运行脚本的机器。

```sh
GAME_URL=http://127.0.0.1:3000 EVIDENCE_DIR=../windows node scripts/verify-devices.mjs
```

要查同一标签页反复进场后的变化，在单独的空目录保留一组[连续试射记录](docs/10-devices.md#连续试射十分钟)。三个参数分别为窗口、轮数和画质。每轮通过界面开火六次，导出 JSON 并核对正式存档。

```sh
GAME_URL=http://127.0.0.1:3000 EVIDENCE_DIR=../series node scripts/verify-sessions.mjs phone 34 auto
```

查看本机细节时，点 **看曲线**。时间轴标出每次按下到收到画面的区间。重测后能查看最近两轮完整的固定试射。

如果只在跑到海边时卡住，选 **手动实战**，暂停或结算后进入 **本机表现 → 看曲线 → 局内最长**。读数页可并排打开两份实战记录。参见[同一台云电脑的 CPU 对照、32 局撤离路线及真机检查方法](docs/10-devices.md)。

跨设备复查时，先在电脑上打开[实战读数](https://tidal-lock.vercel.app/devices.html)，用手机或 iPad 扫码。各自跑完一轮，点 **导出**。支持文件分享的浏览器还可以点 **分享**，把 JSON 发到电脑上。网页不会主动发送文件。离线时用玩家包的 **对比试射记录**，也可以运行下面的第一条命令生成空白对照页。导入两份文件，选择第几次按下扳机，依次核对弹数变化、游戏回执和 WebGL 绘制确认。各项都从按下时计时，不含屏幕扫描。数据只在页面内存里处理，重置会清空导入的记录。优先比较同版本、同分辨率的完整试射。受省电模式、刷新率及机身温度影响，同一设备也会有差别。

```sh
node scripts/compare-devices.mjs ../Tidal-Lock-devices.html
node scripts/verify-comparison.mjs ../Tidal-Lock-devices.html ../windows/chromium-desktop.json ../windows/chromium-phone.json
```

第二条命令用前面浏览器检查导出的两份试射记录，验证导入、显示、逐次开火、拖动时间轴与异常文件处理。制作玩家包时，在第一条命令末尾加 Linux 云电脑上的 `verify-devices.mjs` 输出目录，每个浏览器的记录各放一个目录。生成器只写新文件。内置样本会标为云电脑，个人设备请从页面导入。

跨浏览器联机用一个 Chromium 桌面窗口和一个 WebKit 平板触控窗口。两端从大厅用自动画质建房和加入，复核同一箱物资、换枪及离场。需要先用 `npx playwright install webkit` 安装测试用 WebKit。可选 `WEBKIT_PATH` 指定可执行文件。另一个终端保持预览服务运行。

```sh
GAME_URL=http://127.0.0.1:3000 EVIDENCE_DIR=../duel node scripts/verify-pair.mjs
GAME_URL=http://127.0.0.1:3000 EVIDENCE_DIR=../duel-stay node scripts/verify-pair.mjs --stay
```

两局都让桌面端先离场。第一局从触屏端主动放弃。第二局让角色停在原地，保持在线菜单打开，检查时间、生命、低血提示、阵亡和刷新后的记录。

要让两台电脑实际建房、开箱、一方离开另一方带货撤离，可按[跨主机复验步骤](docs/10-devices.md#两台电脑从公网进同一局)执行。游戏内给朋友的房间码与脚本生成的房间码遵循同一规则。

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

准备扩展一个角色、一段交火或一条路线时，先查[制作与验证速查](docs/12-reuse.md)。[打磨复盘](docs/11-retrospective.md)记录每次取舍及反例，[Agent 入口](AGENTS.md)指向仓库技能和对应的最小检查。比如 `$tidal-polish 增加一种新的守卫角色，复用现有装备和动作系统`，可以直接沿用[通信兵的接入步骤](docs/12-reuse.md#在现有装备上增加守卫)。

设计新内容前，用 `node scripts/find-decisions.mjs "增加一种新的守卫角色，复用现有装备和动作系统"` 查一个相似决定和一个反例。也可直接读[按品类整理的设计取舍](docs/13-decisions.md)，从玩家为什么愿意再冒一次险开始。

在预览服务启动后，运行 `GAME_URL=http://127.0.0.1:3000 node scripts/verify-drill.mjs`。脚本在七种触屏窗口中用真实触控事件走完试射，依次用冲锋枪、狙击枪和步枪击倒三靶。它与固定输入的性能采样分开，检查的是普通大厅、换肩、拖屏、点射和结算。

Playwright 默认使用系统 Chromium 或已安装的 Playwright Chromium。缺少时先执行 `npx playwright install chromium`。本地 E2E 能自动启动开发服务器。仅对获授权的自有服务执行带 GAME_URL 的完整公网测试。它会创建短期房间，改变隔离浏览器的本机存档。

```sh
npm run e2e
node scripts/check-pursuit.mjs
node scripts/check-gunplay.mjs 100
node scripts/decision-window.mjs 128 30
node scripts/check-salvage.mjs 192 30
node scripts/check-handling.mjs --html > ../handling.html
node scripts/verify-handling.mjs ../handling.html
EVIDENCE_DIR=../mix node scripts/verify-mix.mjs
node scripts/formation-review.mjs > ../formation.html
node scripts/verify-formation.mjs ../formation.html
node scripts/check-spacing.mjs
node scripts/check-controls.mjs
node scripts/check-hud.mjs
node scripts/check-adapter.mjs
node scripts/check-pivot.mjs
node scripts/check-pivot.mjs --high
node scripts/check-pivot.mjs --far
node scripts/check-reticle.mjs --full
node scripts/check-visor.mjs --full
node scripts/check-peer.mjs --full
node scripts/check-response.mjs --full
node scripts/check-crossing.mjs
node scripts/check-crossing.mjs --high
node scripts/check-kit.mjs
node scripts/check-gait.mjs
node scripts/check-cadence.mjs
node scripts/check-clearance.mjs
node scripts/check-clearance.mjs --near
EVIDENCE_DIR=../port node scripts/verify-scene.mjs
EVIDENCE_DIR=../combat node scripts/verify-scene.mjs --combat
EVIDENCE_DIR=../passing node scripts/verify-scene.mjs --combat --turn --passing-shot --compare-shadows --compare-port --shore
EVIDENCE_DIR=../depth node scripts/verify-scene.mjs --backdrop
node scripts/verify-scene.mjs --audio
EVIDENCE_DIR=../scale node scripts/verify-scene.mjs --adaptive
npm run build
EVIDENCE_DIR=../fallbacks node scripts/check-fallbacks.mjs
GAME_URL=http://127.0.0.1:3000 EVIDENCE_DIR=../timing node scripts/sample-combat.mjs auto
GAME_URL=http://127.0.0.1:3000 node scripts/verify-release.mjs
```

最后两条命令需在另一个终端先运行 `npm run preview`。`sample-combat` 只接受本机服务，可选 `auto`、`high` 和 `low`，记录试射中界面、场景提交回执和三次扳机的时间。发布复核脚本在同一版本构建后执行。它会逐文件校验首页和 dist 的所有资源，然后通过两个 WebSocket 检查开箱、房主退出和另一人带货离场。测试房间只存活于本次运行。验证脚本通过 Web Crypto 读取文件摘要，使用 HTTPS 或本机回环地址。

若要复核本机构建，可在构建后运行 `npm run preview`，另开终端执行 `GAME_URL=http://127.0.0.1:3000 npm run e2e`。Playwright 访问 localhost、127.0.0.1 和 ::1 时直接连接本机，访问公网测试地址时沿用 HTTPS_PROXY 配置。

`check-peer.mjs` 核对搜索、起身和转向时另一位玩家头盔的可见位置与命中区域。`check-response.mjs` 检查搜箱、开包、快速松手重按和包扎时手与道具的位置。`--compare-shadows` 在相同镜头下逐字节比较开启和关闭动态投影与货柜遮挡优化的画面。`--compare-port` 对照港区绘制范围与固定投影。`--shore` 额外取 20 个位置、80 个镜头覆盖船只、海面、护栏和货柜夹道。

`verify-scene.mjs --combat` 在指定的证据目录内另存 `low-passes.json` 和 `full-passes.json`。每帧分列环境、世界角色与场内特效、手持武器、两类阴影和反射的绘制次数与三角形数，另记退出后的几何体和贴图计数。绘制次数用来比较工作量，实时帧间隔由独立的试射测试采集。

如需手动选用 Chromium，可设置 `CHROMIUM_PATH`。`TRACE=1` 在失败时留存追踪。也可选用 Playwright 安装的 WebKit 或 Firefox 做交叉复核。已自行安装对应 Playwright 版本的浏览器时可用 `TIDAL_BROWSER_PATH` 指定文件。Firefox 选桌面用例，触控旅程中使用 CDP 同步输入的用例只适用于 Chromium。

```sh
npx playwright install webkit firefox
TIDAL_BROWSER=webkit npx playwright test tests/lobby.spec.js
TIDAL_BROWSER=firefox npx playwright test tests/lobby.spec.js --grep-invert 触屏大厅
```

SwiftShader 测试主要验证交互，无法由此推断独显帧率。普通机器若遇到指针锁限制，仍可用键盘转向和空格射击。

- [关卡约定](docs/level.md) 说明容器布局、可通行区域、出口和关卡观察点。
- src/map.js、src/sim.js、src/squad.js、src/routing.js 提供共用的地图、规则、协作和寻路。src/weapons.js 和 src/challenge.js 定义武器与难度。src/range.js 只在本机试射运行。src/level.js 构造环境，src/models.js 加载网格，src/actors.js 和 src/kit 驱动人物、装备和动作。
- src/main.js、src/ui.js、src/profile.js 负责大厅、设置、结算和浏览器存储。src/game.js 管理一局的输入、渲染和资源释放。
- src/network.js、server/rooms.js 和 api/ws.js 实现在线房间。房间数据驻留单个实例，适合短局好友邀请。不同实例可能找不到同一个房号，重试失败可重新建房。没有断线恢复、排位、全局匹配和跨设备同步。
- scripts/issues.mjs 从工作项表读取 10 项任务。默认仅列出，指定 --apply 才在目标仓库存在且授权可写时创建缺少的 GitHub Issues。

## 素材

原始无字海报和生成说明保存在 artwork，大厅使用 public/port.webp，结算场景取自[封锁港实景回放](artwork/weather/README.md#结算时的港区)。可从原图用 ImageMagick 的 `convert artwork/port.png -quality 89 public/port.webp` 恢复。标记和地图为项目内绘制。标题字体为 Noto Sans SC 900 四字子集，授权见 public/Noto-OFL.txt。图标来自 Lucide，三维几何、程序纹理和 Web Audio 合成可在源码中继续编辑。原始音效和两名虚构守卫的普通话对白由 Sound 生成后剪辑，详见[港区声场](artwork/quay/README.md)与[呼援触发条件](artwork/radio/README.md)。游戏随包提供音频，不请求在线声库。
