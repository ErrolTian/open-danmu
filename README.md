<div align="center">

# 🎬 OpenDanmu

**给夸克网盘 / iPhone / NAS 里的美剧，加上「跨平台弹幕」和「AI 文化梗科普」**

*装个插件就能看，不用折腾服务器 · 在电脑发的弹幕，iPhone / iPad 实时同步*

[![Version](https://img.shields.io/badge/release-v0.3.0-0284c7?style=flat-square)](https://github.com/ErrolTian/open-danmu/releases)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Chrome%20%7C%20iPhone%20%7C%20iPad-6366f1?style=flat-square)](#-普通观众30-秒直接用不用懂代码)
[![Backend](https://img.shields.io/badge/sync-Cloudflare%20Workers-f97316?style=flat-square)](#-开发者与-nas-玩家自建与共建)

[🚀 30 秒安装使用](#-普通观众30-秒直接用不用懂代码) · [📱 iPhone / iPad 接入](#-iphone--ipad-看剧接入) · [✨ 为什么做这个](#-为什么需要-opendanmu) · [🛠️ 开发者自建与共建](#-开发者与-nas-玩家自建与共建)

</div>

---

## 这是什么？

你在夸克网盘、百度网盘或自家 NAS 里下载了《The Office》《绝命毒师》《老友记》等经典美剧，但看剧时总觉得少了点什么：
- **没有弹幕**：一个人看喜剧少了大家一起吐槽的氛围；
- **美式梗看不懂**：大量职场黑话、双关笑点、欧美文化典故和幕后彩蛋，光看字幕一头雾水；
- **换个设备/换个网盘就断档**：你在夸克看、朋友在 NAS 看，大家各看各的，弹幕无法互通。

**OpenDanmu** 就是为了解决这个问题而生的开源伴看工具。打开视频后，画面上会叠加两个可独立开关的图层：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  ╭────────────────────────────────────╮                                 │
│  │ [文化梗] World's Best Boss 马克杯   │      ← 梦开始的地方！斯克兰顿！  │
│  │ Michael 桌上那只杯子不是员工送的，   │                                 │
│  │ 而是他在搞笑礼品店自己买来摆拍的。   │           ← 果冻订书机名场面预警 │
│  ╰────────────────────────────────────╯                                 │
│                                                                         │
│                        [ 正在播放：The Office S01E01 ]                   │
│                                                                         │
│                                                      ● 弹幕 [控制面板]   │
└─────────────────────────────────────────────────────────────────────────┘
```

### 这个项目面向谁？

| 你是谁？ | 你能直接获得什么？ | 怎么开始？ |
| :--- | :--- | :--- |
| **🍿 普通美剧观众**（不懂代码） | 装好 Chrome 插件或在 iOS 播放器填一行地址，**免费直连公共云端弹幕池**，看剧立刻有弹幕 + AI 科普 | 直接看下方 [**30 秒上手指南**](#-普通观众30-秒直接用不用懂代码) |
| **💻 开发者 / NAS 玩家** | 完整开源协议（MIT）、Cloudflare Workers + D1 零成本自托管后端、弹弹play v2 兼容 API | 直接跳到 [**开发者与自建区**](#-开发者与-nas-玩家自建与共建) |

---

## ✨ 为什么需要 OpenDanmu？

| 对比维度 | 网盘直接看 | 传统“弹幕搬运”工具 | **OpenDanmu** |
| :--- | :--- | :--- | :--- |
| **美剧 / 海外剧覆盖** | 无弹幕 | 爱优腾没引进就没弹幕 | **AI 增量科普层**（文化梗/双关/彩蛋，0 弹幕也有料） |
| **跨平台实时互动** | 不支持 | 只读旧弹幕，不能发 | **跨网盘/iOS/NAS 统一活水池**，发完立刻全网同步 |
| **上手门槛** | 极低 | 需折腾 Docker / 环境变量 | **极低**：装个插件或填一行 URL 即可开箱即用 |
| **合规与稳定性** | — | 逆向爬大厂接口，随时失效 | **零爬虫**：纯自有社区池 + AI 知识层，长期稳定 |

---

## 🚀 普通观众：30 秒直接用（不用懂代码）

> 插件已默认连接免费公共云端节点，**不需要部署服务器，也不需要配置任何 Key**，装完即可看弹幕和别人共享好的 AI 科普。

### 💻 电脑端（Chrome / Edge 看夸克网盘）

1. 前往 [**Releases 页面**](https://github.com/ErrolTian/open-danmu/releases/latest) 下载最新的 `Source code (zip)` 并解压。
2. 打开 Chrome（或 Edge），地址栏输入 `chrome://extensions/` 回车，打开右上角 **「开发者模式」**。
3. 点击左上角 **「加载已解压的扩展程序」**，选择解压后的 **`extension`** 文件夹。
4. 打开 **[夸克网盘](https://pan.quark.cn/)** 播放《The Office》S01E01（或任意美剧），点击视频右下角 **「弹幕」** 按钮：
   - **自动同步**：自动匹配剧集并加载云端弹幕与 AI 科普卡片；
   - **实时互动**：输入框打字回车，立刻同步给所有在看同一集的观众；
   - **时间轴微调**：如果片源片头长度不同，点 `-5s / -0.5s / +0.5s / +5s` 随时对齐；
   - **自己生成新剧集的 AI 科普**（可选）：点浏览器右上角插件图标填入 DeepSeek / OpenAI Key，上传 `.srt` 字幕即可生成，并可点 **「共享到云端」** 造福其他观众！

### 📱 iPhone / iPad 看剧接入

如果你习惯在手机/平板上看夸克网盘里的美剧，推荐使用支持**挂载夸克网盘 + 自定义弹幕源**的播放器（如 **SenPlayer**、**VidHub**、**Forward**、**Fileball**）：

1. 在播放器中挂载你的夸克网盘（或 WebDAV / AList）。
2. 在播放器的 **「弹幕设置 → 自定义弹幕 API / 弹弹play 服务器」** 中填入：
   ```text
   https://opendanmu-api.opendanmu.workers.dev
   ```
3. 播放《The Office》S01E01：
   - 普通吐槽弹幕自动滚动显示；
   - 云端 **AI 文化梗科普** 会自动以**顶部天蓝色置顶弹幕**（`【AI科普·...】`）优雅呈现！

> 💡 如播放器仅支持直接导入 `.xml` 弹幕链接，可使用：
> `https://opendanmu-api.opendanmu.workers.dev/v1/episodes/tmdb:2316:s01:e01/xml`

---

## 🛠️ 开发者与 NAS 玩家：自建与共建

### 系统架构

```mermaid
flowchart LR
    Web["Chrome 扩展<br/>夸克网盘网页端"]
    IOS["iPhone / iPad 播放器<br/>SenPlayer / VidHub / Forward"]
    API["Cloudflare Workers<br/>opendanmu-api"]
    DB[("Cloudflare D1<br/>episodes / comments / trivia")]

    Web <-->|"Native REST v1<br/>tmdb:2316:s01:e01"| API
    IOS -->|"DanDanPlay v2 / XML<br/>episodeId: 23160101"| API
    API <--> DB
```

<details>
<summary><strong>📦 点击展开：1 分钟免费自托管你的私人同步后端（Cloudflare Workers + D1）</strong></summary>

Cloudflare 免费版每天提供 **10 万次请求 + 5GB D1 数据库**，零运维成本：

```bash
git clone https://github.com/ErrolTian/open-danmu.git
cd open-danmu/server
npm install

# 1. 复制配置模板
cp wrangler.toml.example wrangler.toml

# 2. 登录 Cloudflare 并创建 D1 数据库（将输出的 database_id 填入 wrangler.toml）
npx wrangler login
npx wrangler d1 create opendanmu-db

# 3. 初始化表结构并写入《The Office S01E01》预置数据
npm run db:init:remote

# 4. 部署上线，并在插件右上角设置中把 Server URL 改为你的域名
npm run deploy
```

</details>

<details>
<summary><strong>🔌 点击展开：开放 API 接口列表</strong></summary>

- `GET /health` — 服务状态与收录集数检查
- `GET /v1/episodes/:episodeId` — 拉取某集的弹幕与 AI 科普（如 `tmdb:2316:s01:e01`）
- `POST /v1/episodes/:episodeId/comments` — 提交弹幕（自动限流与长度校验）
- `POST /v1/episodes/:episodeId/trivia` — 批量共享 AI 科普卡片包
- `GET /v1/episodes/:episodeId/xml` — 导出标准 Bilibili XML 弹幕流
- `POST /api/v2/match` & `GET /api/v2/search/episodes` & `GET /api/v2/comment/:id` — 弹弹play v2 兼容协议

</details>

---

## 🗺️ 路线图 & 欢迎参与共建

本项目刚刚起步，非常欢迎同样爱看美剧、爱折腾 NAS/网盘的朋友一起加入：

- [x] **v0.1**：夸克网盘网页端挂载 + 双图层渲染 + AI `.srt` 科普生成
- [x] **v0.2**：Cloudflare Workers + D1 跨平台在线同步 + AI 科普全网共享
- [x] **v0.3**：弹弹play v2 协议兼容层 + XML 导出，打通 iPhone / iPad 播放器
- [ ] **v0.4**：[**适配百度网盘、阿里云盘、115 网盘**](https://github.com/ErrolTian/open-danmu/issues/1)（`good first issue`）
- [ ] **v0.5**：[**基于字幕锚点的跨版本自动时间轴对齐**](https://github.com/ErrolTian/open-danmu/issues/2)
- [ ] **持续征集**：[**贡献更多经典美剧的 AI 文化梗/彩蛋包**](https://github.com/ErrolTian/open-danmu/issues/3)（不会写代码也能参与！）

## ⚖️ 合规声明

本项目仅提供视频播放器之上的弹幕渲染、跨平台同步与 AI 伴看辅助层，**不提供、不存储、不索引任何影视资源或网盘分享链接，不内置任何商业平台爬虫**。

## 📄 License

[MIT License](./LICENSE) © 2026 ErrolTian
