# 潮汐禁区 · #34、#33 一次发布后的复验

**[正式站](https://tidal-lock.vercel.app/) · [c4329b1](https://github.com/madlouse/tidal-lock/commit/c4329b19dffee84de047e5730a7da509bb246fb8) · 2026-12-30 UTC。** 先合并 [#34](https://github.com/madlouse/tidal-lock/pull/34) 为 [32809a8](https://github.com/madlouse/tidal-lock/commit/32809a83fa86d786991fcdb3e3cd2243a56b32d3)，随后合并 [#33](https://github.com/madlouse/tidal-lock/pull/33)。每次都核对主线快照、PR 提交、合并后两个父提交和完整 Git 树。最终树为 `7a7261a34709c6e38bc740fb1d9ae43ccc60d546`，和合并前实测树完全相同。#32 保持独立开放。

## 上线与可用性

- 重新检出实际合并提交，282/282，343 项源文件校验，生产构建与候选一致。按项目发布流程先用受保护地址验包，随后只切一次正式域名。部署 `dpl_FhJTKtaCcD2kU8MWNPEH9yaybjpC`。
- 授权预发、正式域名浏览器下载和独立 HTTP 复核，59 个文件共 9,309,788 字节，正文及各资源 SHA-256 全部一致。[发布记录](release.json) · [预发摘要](pre-release.json) · [公网摘要](initial-public.json) · [浏览器下载与房间记录](releaseLive.log) · [11:03 UTC 再次对比](confirmed.json)
- 公网双人独立连接，双方均看到两份拾取。房主断开后客端击倒 2 名守卫，剩余 100 HP，携 380 价值物资撤离。对局计时 13.47 秒。另用双浏览器确认两岸通信兵对称、换枪同步，只有被盯方收到警告。两端记录的派出事件一致。
- 正式版原脚本，Chrome 首轮 51/52，完整重跑 52/52。WebKit 选测 11/11，覆盖横屏、开火、背包和巡逻等。组件脚本由本地 Vite 提供，四组通过，分别为[战斗](tool-combat.log)、[音频](tool-audio.log)、[场景](tool-scene.log)、[自适应](tool-adaptive.log)。 [用例结果](runs.txt)。[合并前的三轮原版记录](https://github.com/madlouse/tidal-lock/blob/9510cfce659a789e66a978c8ee4981f531e7c541/orca/relay-49e22d3-fc1b1b2/README.md)、[检索与文档验证](https://github.com/madlouse/tidal-lock/blob/f3c60a5efaee0b5ebb038cf3ff186cf7b55e2fa0/orca/decisions-fc1b1b2/README.md)。
- 已知 P2 自动化问题 [#36](https://github.com/madlouse/tidal-lock/issues/36)。844 × 390 原路线进圈时剩 26 HP，包扎完成前被 6 米外狙击手击倒，原用例要求撤离成功。[失败时现场](https://github.com/madlouse/tidal-lock/blob/f3e9d4d9d96cd7f88314415fdaef9d1d30767f03/live/c4329b1/j6/in-ring.png) · [结算](https://github.com/madlouse/tidal-lock/blob/f3e9d4d9d96cd7f88314415fdaef9d1d30767f03/live/c4329b1/j6/settlement.png)。原脚本第二轮同尺寸[进圈](repeat-ring.png)时剩 92 HP，4/4，2 击倒，[带出航海罗盘 1,480](repeat-win.png)。本页不计入测试改稿的成绩。

## 识别、行动和反制

Mac mini M4，10 核 GPU、16 GB、macOS 27.0.1，Chrome 159.0.8154.113，ANGLE Metal、1920 × 1080，120 Hz，DPR 1。[硬件与渲染器](gpu.json)。桌面锁屏，有界面 Chrome 页面可见并持焦。由浏览器键鼠与触点驱动，时间取自页面。移动设备尺寸为模拟，未覆盖实体 iPhone、iPad、真人操作或实际出光。

![双人镜内识别](shift-signal-sighted.png)

普通大厅，标准第一人称，关闭巡逻，搜完首箱全速前进。以通信兵呼援文字首次可见为零点。下表各行是独立实跑，未写入种子。右前方向在这一局有遮挡，其他布防需要按场地选择。

| 操作 | 触发后的结果 |
|---|---|
| 固定哨直冲 | 1,616.8 ms 后派出增援 |
| 提示后 309.8 ms 右前转 | 830.3 ms 后提示消失，原定时限过去仍未派出 |
| 提示后 311.9 ms 左后退 | 1,599.3 ms 后仍派出 |
| 默认巡逻两局 | 分别 1,601.0、1,614.5 ms 后派出 |
| 667 × 287 模拟触控 | 直冲 1,601.6 ms 派出，右前斜跑 849.6 ms 打断。双提示与开镜键最小间隔 12 CSS px |
| 844 × 390 和 1180 × 820 模拟触控 | 前者 1,600.5 ms 派出，后者 842.3 ms 打断 |

6 局桌面共捕捉到 286 次两条警示同时出现的页面采样。没有重叠、缺少计时条或超出视口。另 4 局独立模拟触点共 23 次双警示采样，按钮中心仍可命中。667 直冲在截图完成时狙击警示已消失，双行画面见下方 844 横屏及[合并前 667 截图](https://github.com/madlouse/tidal-lock/blob/9510cfce659a789e66a978c8ee4981f531e7c541/orca/relay-49e22d3-fc1b1b2/667-rush-1-dual.jpg)。

![844 横屏同时显示狙击与呼援](844-rush-1-dual.jpg)

[双人警示](shift-signal-call.png) · [双人派出](shift-signal-sent.png) · [桌面双行](double-overlap.jpg) · [直冲](straight-end.jpg) · [进掩体后](right-end.jpg) · [巡逻](patrol-active.jpg) · [667 横屏](667-cover-1-end.jpg) · [平板](1180-cover-1-end.jpg)

[桌面摘要](M4-samples.json) · [桌面逐次读数](cues.json) · [触屏摘要](narrow-samples.json) · [触屏逐次读数](touch-cues.json)。8 次进出检查中均观察到一次上下文丢失、画布移除和返回大厅后零残留游戏画布。[资源释放记录](exits.json)。与功能测试并行，未纳入正式性能基准。

[外环 P2 与独立 #32 预演](https://github.com/madlouse/tidal-lock/blob/64bda4ab62dcf91e247f43e5adb13e2b70d10bdf/live/c4329b1/shore/README.md)。封锁难度，护栏双箱 192/200，上一版 193/200，不属于本轮交付的修复内容。
