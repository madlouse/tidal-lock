# v1 可执行工作项

[换防实测与截图](09-shift.md) · [断潮行动记录](07-verification.md) · [首版记录](05-validation.md)

每行对应一条 [GitHub Issue](https://github.com/madlouse/tidal-lock/issues)。TL 编号用于标记依赖，最后一列链接到复核方法、实现与测试。

| ID | 标题 | 范围与验收标准 | 依赖 | GitHub |
|---|---|---|---|---|
| TL-01 | 冻结首局体验与验收路径 | 明确 180 秒目标、地图路线、胜负边界、UI 和技术决策，列出 J1–J6 | 无 | [#1](https://github.com/madlouse/tidal-lock/issues/1) |
| TL-02 | 制作封锁港地图和信号 | 同一坐标表驱动碰撞和模型。包含可通行中路、两翼、10 箱、2 出口与天际线，验收 L1–L4 | TL-01 | [#2](https://github.com/madlouse/tidal-lock/issues/2) |
| TL-03 | 实现搜物和撤离规则 | 可中断读条、容量、重复搜索保护、空包限制、死亡超时和放弃，规则测试覆盖 | TL-01 | [#3](https://github.com/madlouse/tidal-lock/issues/3) |
| TL-04 | 实现弹道与 AI | 射线遮挡，6 名 AI 有巡逻与交战状态，换弹、治疗、击倒搜身，可测首遇 | TL-02 | [#4](https://github.com/madlouse/tidal-lock/issues/4) |
| TL-05 | 制作武器与角色反馈 | 第一人称枪械、瞄具、人物、动画、弹道和命中效果，区分真人与守卫 | TL-04 | [#5](https://github.com/madlouse/tidal-lock/issues/5) |
| TL-06 | 交付行动大厅和存档 | 原创主视觉，模式、操作与设置可用，结算只记一次，仓库和战绩可重载 | TL-01 | [#6](https://github.com/madlouse/tidal-lock/issues/6) |
| TL-07 | 接通实战与触屏 | 鼠键、触摸、准星、地图、进度、补给、静音和暂停，重新部署清空瞬时状态 | TL-02,03,04,05,06 | [#7](https://github.com/madlouse/tidal-lock/issues/7) |
| TL-08 | 建立在线双人房间 | 服务端接收输入、同步共同世界，房码可用，错误、取消、掉线及对局结束有反馈 | TL-03,04 | [#8](https://github.com/madlouse/tidal-lock/issues/8) |
| TL-09 | 执行端到端验收 | 本地测试、两个浏览器上下文、触屏尺寸截图、异常路径，保留实测与限制 | TL-07,08 | [#9](https://github.com/madlouse/tidal-lock/issues/9) |
| TL-10 | 发布与复核 | 代码及文档入 GitHub，Vercel 生产部署，复测公开入口与联机，记录版本和回退办法 | TL-09 | [#10](https://github.com/madlouse/tidal-lock/issues/10) |
