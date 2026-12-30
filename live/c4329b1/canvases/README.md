# 退出对局后的画布引用 · c4329b1

[正式站](https://tidal-lock.vercel.app/) · [当时的主线](https://github.com/madlouse/tidal-lock/commit/c4329b19dffee84de047e5730a7da509bb246fb8) · [#12 追踪起点](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/README.md) · [线索和复算](verification.txt)

**退出后，页面不再显示战场，但已移除的画布仍能从页面持有的几何体到达。** 两组独立 Chrome 分别跑完 12 局和 8 局，均在结束后强制回收两次，浏览器分别报告 12 和 8 张已脱离文档的 `CANVAS#world`。8 局组在枚举节点前先取堆快照，8 张旧画布各有一条来自同一个精灵几何体的引用路径。

这与退出后页面的 `#world` 数量为 0、旧的 WebGL 上下文已报告丢失并不矛盾。这两项只能说明画布已移出页面、上下文不再工作，无法证明旧对象已可回收。没有实测物理显存占用，也没有证据说明这一缺陷引起了另一批次的 138.6 ms 间隔。

## 独立复现

1. 2026-12-30 UTC，Mac mini M4 十核 GPU、16 GB、macOS 27.0.1。打开无扩展的新 Chrome 159.0.8154.113，1920 × 1080、DPR 1、120 Hz，ANGLE Metal M4。有界面，系统锁屏，页面可见且持焦。全程使用同一标签页，各组独立进程。仅普通单人，不动线上房间。
2. 进入行动。看到 HUD 和首帧后按 Esc，选择放弃行动，确认放弃，退回大厅。重复。exits 组每次打开出战配置，选封锁和 AR-30，按右肩、第一人称、第一人称、右肩重复。simple 和 before 组不动配置，直接开始。
3. 回厅 150 ms 后读取浏览器计数。在第 4 局、每 12 局和最后一局，加做一次回收，190 ms 后取样。再等 3,650 ms，再次回收，190 ms 后取样。均在离开战场后执行。下表列末次取样。没有注入页面监听器，没有持续场景探针，没有开启浏览器时间线追踪。
4. simple 在最后查询一次 `DOM.getDetachedDomNodes`。before 在这一步之前先对独立测试页面取一次堆快照，在内存中只提取到画布的引用路径，不保存完整快照。exits 不查询节点树，只取计数。三组互不复用历史。

[首局结算](data/exits/exit-1.jpg) · [第 72 局结算](data/exits/exit-72.jpg) · [回到大厅](data/exits/lobby.jpg) · [系统抽查](data/exits/status.json) · [浏览器版本与首页哈希](data/exits/version.json)

## 实测

| 独立组 | 局 | DOM 节点 | 页面元素 | 监听器 | JS 已用 MiB | 关联存储 MiB |
|---|---:|---:|---:|---:|---:|---:|
| exits | 4 | 266 | 153 | 43 | 10.109 | 7.435 |
| exits | 12 | 274 | 153 | 43 | 11.267 | 7.435 |
| exits | 24 | 286 | 153 | 43 | 12.147 | 7.435 |
| exits | 36 | 298 | 153 | 43 | 12.816 | 7.435 |
| exits | 48 | 310 | 153 | 43 | 13.441 | 7.435 |
| exits | 60 | 322 | 153 | 43 | 14.046 | 7.435 |
| exits | 72 | 334 | 153 | 43 | 14.644 | 7.435 |
| simple | 4 | 263 | 153 | 43 | 9.989 | 7.435 |
| simple | 12 | 271 | 153 | 43 | 11.164 | 7.435 |
| before | 4 | 263 | 153 | 43 | 9.995 | 7.435 |
| before | 8 | 267 | 153 | 43 | 10.536 | 7.435 |

DOM 节点计数含已脱离页面的节点，页面元素用 `document.querySelectorAll('*')` 计数，两列不能直接相减作为脱离节点数。单看 JS 堆变化也不足以判定泄漏。直接证据来自节点类型和引用路径。

- [72 局计数](data/exits/counts.json) · [72 次实际进场](data/exits/rounds.json) · [12 局节点分类](data/simple/detached.json) · [8 局节点分类](data/before/detached.json) · [8 条路径](data/before/paths.json)
- 在 c4329b1 的 `three.core-CWszy6yG.js` 中，模块变量 `rd` 是 Three.js Sprite 共用的几何体。8 个路径末段都是 `rd → _listeners → dispose → 数组中的不同回调 → WebGL2RenderingContext → canvas`。结论以本版本的符号映射为准。
- [场景销毁](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/src/actors.js#L239-L255) 特意排除 Sprite 几何体。[预热副本](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/src/kit/effects.js#L391-L421) 与实战枪口焰、烟雾、狙击镜反光都要覆盖。仓库锁定的 Three.js r180 在 `src/objects/Sprite.js` 共享默认几何体，`src/renderers/webgl/WebGLGeometries.js` 为每个用过它的渲染器注册释放回调。

## 复核

执行 `python3 method/verify.py` 核对 [SHA-256 清单](sha256.json)、每次进退、回收后的计数和路径。实机脚本按组是 [72 局](method/exit.mjs)、[12 局](method/label.mjs)和 [8 局](method/trace-dom.mjs)，分别传入参数 `exits 72 plan`、`simple 12 plain`、`before 8 plain`。输入要求 macOS、Chrome、Playwright 及与本批相同的生产首页，产物只写全新目录。堆分析只应在本次新建的专用测试页执行。
