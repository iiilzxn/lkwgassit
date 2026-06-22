# 宠物对战模拟器

> 回合制宠物对战模拟器 — 基于洛克王国（Roco Kingdom）游戏机制
<img src="./data/img1.jpg">
<img src="./data/img2.jpg">
<img src="./data/img3.jpg">
<img src="./data/img4.jpg">

**🤖 此项目 100% 由 AI辅助开发完成。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 功能

| 模块 | 状态 | 说明 |
|------|:----:|------|
| 宠物图鉴 | ✅ | 增删改查、本地图片、多条件搜索排序、导入导出 |
| 技能图鉴 | ✅ | 6 标签、4 分类（物理/魔法/状态/防御）、导入导出 |
| 能力计算器 | ✅ | 天赋 + 性格 + 等级，6 维实时计算 |
| 伤害计算器 | ✅ | 三栏布局、队伍集成、完整公式逐步分解 |
| 自定义性格 | ✅ | 9 种预设 + 用户自定义 |
| 队伍管理 | ✅ | 15 × 6 槽位、愿力/首领化 |
| 数据导入导出 | ✅ | `.petsim` 格式 |
| 对战模拟 | ⬜ | 计划中 |
| 对战回放 | ⬜ | 计划中 |

---

## 快速开始

```bash
npm install
npm start
```

**要求**: Node.js 18+、Windows / macOS / Linux  
**分辨率**: 1280×720

---

## 技术栈

| 层 | 技术 |
|---|------|
| 桌面框架 | Electron 33 |
| 语言 | TypeScript 5 |
| 界面 | 原生 HTML/CSS，零前端框架 |
| 存储 | localStorage |
| 图片 | `petimg://` 自定义协议 |
| 文件 I/O | Electron Dialog + IPC |

---

## 目录结构

```
src/
├── main.ts                     # Electron 主进程
├── preload.ts                  # contextBridge
├── core/                       # 纯逻辑（可脱离 Electron）
│   ├── types.ts                # 全部类型
│   ├── element-matrix.ts       # 18×18 克制表
│   ├── ability-calc.ts         # 能力值公式
│   ├── damage-calc.ts          # 伤害公式
│   └── data-manager.ts         # 单例数据加载器
├── data/                       # 静态 JSON
│   ├── elements.json           # 18 属性定义
│   └── natures.json            # 9 种性格
├── pet_img/                    # 宠物图片（用户自行管理）
└── renderer/
    ├── index.html              # 单页面骨架
    ├── app.ts                  # 全部 UI 逻辑
    └── css/style.css           # 暗色主题
```

---

## 游戏机制

### 18 属性

普通 · 草 · 火 · 水 · 光 · 地 · 冰 · 龙 · 电 · 毒 · 虫 · 武 · 翼 · 萌 · 幽 · 恶 · 机械 · 幻

双属性克制上限 3×（双倍克制），下限 0.25×（双倍抵抗）。

### 能力值公式

- **非 HP**: `L = (种族值 + 天分×3) / 100` → `(L×LV + L×50 + 10) × 性格修正 + 50`
- **HP**: `L = (种族值HP + 天分×3) / 100` → `((2L+1)×LV + L×50 + 10) × 性格修正 + 100`
- 性格: 加成 ×1.2，削弱 ×0.9，其余 ×1.0
- 天分: 每项 0–10，最多 3 项

### 伤害公式

```
显示威力 = (基础威力 × 应对倍率 + 固定加成) × 威力乘区 × 本系加成 × 克制倍率 × 能力等级
实际伤害 = 攻击能力值 × 显示威力 × 0.9024 / 防御能力值
```

- 本系加成: 1.25（宠物属性 = 技能属性）
- 能力等级: `(1 + 攻击提升% - 防御降低%) / (1 + 攻击降低% + 防御提升%)`

---

## 导入导出

宠物图鉴和技能图鉴各自独立操作，`.petsim` 格式。

- **导出**: JSON → Base64 编码 → 文件
- **导入**: 选文件 → 解析 → 逐条校验 → 数量确认 → 清空替换

---

## AI 开发声明

本项目 **100% 由 AI 辅助开发**。所有代码、样式、架构设计、调试均由 AI 在用户指导下生成。

**开发模式**: 人机协作
- 用户提供需求、游戏机制知识、设计约束、反馈
- AI 负责实现、架构、修复


---

## 许可证

本项目基于 **MIT License** 开源。详见 [LICENSE](LICENSE) 文件。

```
MIT License

Copyright (c) 2025–2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

---

## 免责声明

本项目为粉丝同人工具，与腾讯或洛克王国官方无关。所有宠物、技能名称及相关知识产权归其各自权利人所有。
