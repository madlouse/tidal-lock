# 潮汐禁区 · 断潮行动复验

[工作项与验收标准](04-issues.md) · [产品需求](01-prd.md) · [剧情与场景重放](06-encounter.md) · [制作、源文件与重建](../artwork/rig/README.md)

本轮以 [ef233ba](https://github.com/madlouse/tidal-lock/commit/ef233bac94b26ad9fcc13f3bbc8d2ef11a87e71c) 的客户端、房间服务和素材为准。本机启动脚本独立于正式站点。运行环境为 Node.js 24.22.3、npm 11.19.1、Chromium 156.0.8078.79 和 Playwright 1.66.1。浏览器使用软件 WebGL，桌面键鼠与触控模拟分别执行，双人使用相互隔离的浏览器上下文。

| 检查 | 结果 | 复现入口 |
|---|---|---|
| GitHub 恢复 | 新目录克隆 main，核对版本，按锁文件安装，构建成功 | `npm ci`、`npm run build` |
| 规则和组件 | 49/49 通过，无跳过 | `npm test` |
| 本地构建 | 18/18 通过，约 3.9 分钟，保存 27 张截图 | `npm run preview` 与 `GAME_URL=http://127.0.0.1:3000 npm run e2e` |
| 本地资源 | 22 个文件状态码、大小与 SHA-256 一致，含主页、Web Worker 与三档模型 | [发布复核脚本](../scripts/verify-release.mjs) |
| 独立双端 | 本地两箱价值为 12,600 与 720。房主离开后另一名玩家击倒两名守卫，剩余 80 点生命，带出价值 720 | 两个 WebSocket 连接，服务端接收操作输入 |
| 断网 | 本机服务发出 HTML 后关闭，浏览器断网完成装备检视、搜箱、击倒、撤离和返回大厅。解压交付包后复测通过 | [单文件导出](../scripts/standalone.mjs) 和 [断网检查](../scripts/verify-offline.mjs) |

## 六条玩家旅程

| 场景 | 看到的结果 | 主要工作项 |
|---|---|---|
| J1 搜物和带出 | 本地局击倒 1 名守卫，带出 1 件铱金样本，价值 12,600。刷新后核对资产、仓库各项和单条战绩，再出击时恢复 100 生命、30/90 弹药、2 份补给、空包 | [#3](https://github.com/madlouse/tidal-lock/issues/3) · [#6](https://github.com/madlouse/tidal-lock/issues/6) |
| J2 中断和恢复 | 过早松开搜索不会得到物品。带货进圈，退回圈外时进度归零，再次进入从 3 秒起计。另一局打开背包时计时暂停，放弃只增加一条失败记录 | [#3](https://github.com/madlouse/tidal-lock/issues/3) · [#7](https://github.com/madlouse/tidal-lock/issues/7) |
| J3 交火与失败 | 同时开镜和开火，退镜后换弹。击倒、弹着与受击反馈、侧向脚步、受伤、治疗、守卫呼援和多人锁定。阵亡无带出收益。超时由规则测试复核 | [#4](https://github.com/madlouse/tidal-lock/issues/4) · [#5](https://github.com/madlouse/tidal-lock/issues/5) |
| J4 双人 | 两端分别加入，主路相遇，能辨识红臂带守卫和橙臂带回收员。分别检查玩家击倒与独立结算、房主断开与另一端继续 | [#8](https://github.com/madlouse/tidal-lock/issues/8) |
| J5 异常 | 处理无效房号、取消、第三人加入被拒与中断。仅在测试浏览器内替换首次模型下载，返回损坏内容后可在同页重试，不写失败战绩。另验关闭 WebGL 2、无房间服务、禁用存储与指针锁 | [#8](https://github.com/madlouse/tidal-lock/issues/8) · [#9](https://github.com/madlouse/tidal-lock/issues/9) |
| J6 大厅和设备 | 模式、设置、帮助、仓库和检视。390×844 竖屏与 844×390 横屏布局。横屏下用触摸模拟完成搜索、开火、冲刺和撤离，另测瞄准、换弹与暂停 | [#6](https://github.com/madlouse/tidal-lock/issues/6) · [#7](https://github.com/madlouse/tidal-lock/issues/7) |

[需求和边界 #1](https://github.com/madlouse/tidal-lock/issues/1) 由这六条旅程和模拟测试共同覆盖。[地图 #2](https://github.com/madlouse/tidal-lock/issues/2) 与 [发布 #10](https://github.com/madlouse/tidal-lock/issues/10) 另按下文检查。

### 本地浏览器原图

| J1 带出结算 | J2 离开后重进撤离圈 |
|---|---|
| [![结算](media/acceptance/escaped.png)](media/acceptance/escaped.png) | [![重新倒计时](media/acceptance/extract-restart.png)](media/acceptance/extract-restart.png) |
| J3 精细档开镜 | J3 换弹中收到呼援 |
| [![瞄具](media/acceptance/full-scope.png)](media/acceptance/full-scope.png) | [![呼援](media/acceptance/guard-call-reload.png)](media/acceptance/guard-call-reload.png) |
| J4 房主面对另一名玩家与守卫 | J4 另一端回望 |
| [![第一端](media/acceptance/opponents-0.png)](media/acceptance/opponents-0.png) | [![第二端](media/acceptance/opponents-1.png)](media/acceptance/opponents-1.png) |
| J5 浏览器禁止本地存档 | J6 横屏触摸模拟撤离 |
| [![临时设置](media/acceptance/storage-unavailable.png)](media/acceptance/storage-unavailable.png) | [![触屏撤离](media/acceptance/touch-exit.png)](media/acceptance/touch-exit.png) |

[装备检视](media/acceptance/inspect-guard.png) · [弹匣退出](media/acceptance/magazine-0-out.png) · [多人锁定](media/acceptance/guard-pincer.png) · [竖屏大厅](media/acceptance/lobby-mobile.png) · [原图校验值](media/acceptance/SHA256SUMS)

J1 至 J6 来自多局对照。两端的图像取自同一房间，两个独立浏览器上下文的显示时刻可能相差一帧以上。横屏触控为 Chromium 模拟。

## 对局与画面

[![第 17 秒，正面接敌和两翼包围](media/formation.jpg)](media/formation.mp4)

[合围的 330 帧](media/formation.mp4) · [擦身时开火](media/passing.mp4) · [人物、倒地、开镜与换弹](media/action.mp4)

- 100 个固定种子。原地停留到第 10.25 秒均有至少两名守卫接令。第 17 秒最近的守卫在 6.67 至 6.80 米，其中 71 组在左右两侧同时有目击者。另一条固定路线在同一批种子中 100 次均带货撤离。固定输入用来暴露退化，不能预测真实玩家胜率。
- 地图从两端检查中路、箱巷、岸线、信号、箱盖和重新部署。两处有效半径均为 3 米。两档各 9 张地图静帧。仅环境主通道为 7–19 次绘制，精细档第一帧另有 2 次阴影绘制。卸载地图后几何和纹理计数均归零。另取两档共 16 组同视角、同姿势的画面，比较使用缓存和直接绘制的 RGBA 分量。各组绝对差的均值均小于 0.078，量程为 0–255。
- 装备和第一人称检视共 35 张静帧，两档画质的主动作各 264 帧、错身各 60 帧、合围 330 帧。共 978 帧，按原速解码后核对连续帧和关键原图。另在重新克隆的仓库重跑两档共 40 个交火画面，22 张截图逐字节相同，其余画面有随机散布的火花、飞壳等差异。三份 GLB 在干净目录重新生成后逐字节一致。Blender 工程有 42 个对象，40 个分件各 193 帧，将 7,720 个局部变换矩阵与新目录的实时姿势采样对照，最大元素误差约为 5.40 × 10⁻⁷。
- 浏览器 Web Audio 在 44.1 kHz 下复核左右方向和远近。单侧脚步与远处枪声的另一声道为零，弱声源的均方根音量不到强声源的三分之一。换弹的三段声响分别有输出。静音和取消后的双声道均为零。没有进行主观听评。

### 对照失败画面补做的回归

| 原现象 | 后续可复核的结果 |
|---|---|
| 首哨倒下后，增援看不到原地射手 | 首次开火结束静默准备期。种子 1 的首哨倒下后，增援能再次看见玩家并开火，躲到货柜后仍能切断视线 |
| 守卫腿部穿过首箱，错身时枪与护具相交 | 低箱进入守卫绕行范围。560 步退守路线中检查接近箱子的 140 帧。两档画质、两种视距、两种输入和三种更新频率共 24 组错身复测，所选部件未检出三角面相交 |
| 急停时脚还停在上一帧的远处 | 重放曾达到 1.778 倍的站定姿态，第 510 步双腿比例均为 1.00。另从规则与不规则间隔共采 70,062 个姿态，最大比例为 1.026 |
| 抽匣画面可能同时显示满弹与搜箱提示 | 退匣读数 28/90，恢复后 30/88。精细画质键鼠复跑 5/5，抽匣时仍显示更换弹匣。连续动作另用固定时钟录像复核。对可见姿势、弹量、备弹和提示在同一次浏览器更新内记录。模拟换弹仍为 1.6 秒 |
| 贴身火花进入镜头，退出后提示音继续响 | 本人受击使用声音和屏幕反馈，近镜火花被移除，其他命中仍可见。暂停与退出取消待播音效 |

## 发布和回退

- **本次只记录本地验收。** [#10](https://github.com/madlouse/tidal-lock/issues/10) 的生产发布及公网验收仍待完成。[正式站点](https://tidal-lock.vercel.app/) 上次核对时指向 `dpl_8m2XoTYSR2sh7PXrdzZ9AGzuv4Yt`。GitHub 主分支不自动触发部署。
- 发布后，在同一份构建上执行 `GAME_URL=https://tidal-lock.vercel.app npm run e2e` 和 `GAME_URL=https://tidal-lock.vercel.app node scripts/verify-release.mjs`。记录部署 ID、源码提交、逐文件校验和双端结算。
- 在项目的 Deployments 中按 ID 找到上一次验证过的版本 `dpl_8m2XoTYSR2sh7PXrdzZ9AGzuv4Yt`，确认与[上一版记录](05-validation.md)相符。需要回退时，选择该版本并执行 Instant Rollback。确认恢复后，从对应源码版本重建，在正式域名核对主页、双端房码、两箱同步及撤离。回退步骤已记录，本轮未改变历史部署。
- 进程内房间不会迁移到另一实例或新版本，发布或回退前宜让现有对局结束。跨地域压测、重连恢复、真机 GPU 帧率、屏幕触感和耳机听感均未实测。角色采用分件动画与实时关节求解，未做全身物理、面部表演或实拍动捕。

复现命令见 [README](../README.md)。测试机的浏览器策略拦截直接打开本地 HTML，报错为 `ERR_BLOCKED_BY_ADMINISTRATOR`。离线验证使用只监听 `127.0.0.1` 的临时服务，检查了返回内容与打包的 HTML 逐字节一致。直接双击文件的行为未在本机验证。
