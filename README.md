# OpenDanmu · 跨平台云盘美剧弹幕与 AI 伴看 (v0.3)

> 不做大厂存量弹幕的脆弱搬运工——打造**跨网盘/跨 NAS/跨移动端统一的原生弹幕活水池**与 **AI 文化梗/彩蛋科普副驾驶**。

## 核心特性 (v0.3)

- **全端在线同步（Cloudflare Workers + D1）**：
  - 统一使用 `tmdb:{id}:s{season}:e{episode}`（例如《The Office》S01E01 为 `tmdb:2316:s01:e01`）作为全球唯一主键；
  - 桌面端（Chrome 夸克网盘扩展）与移动端（iPhone / iPad 播放器）实时共享同一个云端弹幕池；
  - **新增弹弹play v2 协议兼容层 + 标准 XML 导出**：直接接入 iOS/iPadOS 热门网盘播放器（SenPlayer、VidHub、Fileball、Forward 等），AI 科普自动以**顶部天蓝色置顶弹幕**优雅呈现。
- **AI 科普“一次生成、全网免费共享”**：
  - 上传 `.srt` 字幕调用 DeepSeek / OpenAI / Ollama 生成美剧文化梗、英语双关笑点与彩蛋卡片；
  - 一键共享到云端后，其他观看同一集的用户（含 iPhone/iPad 端）**无需配置 API Key 即可开箱即享**。

---

## 三、iPhone / iPad 移动端接入指南（夸克网盘 + 第三方播放器）

由于 iOS 系统沙箱限制无法直接向官方夸克 App 注入弹幕，推荐使用支持**挂载夸克网盘 + 自定义弹幕源**的 iOS/iPadOS 播放器（如 **SenPlayer**、**VidHub**、**Fileball**、**Forward**）：

1. 在播放器中添加你的夸克网盘（或 WebDAV / AList）。
2. 在播放器的 **「弹幕设置 -> 自定义弹幕 API / 弹弹play 服务器」** 中填入你的云端地址：
   ```text
   https://opendanmu-api.opendanmu.workers.dev
   ```
3. 播放夸克网盘中的《The Office》S01E01（文件名包含 `The Office` 和 `S01E01` 即可自动匹配）：
   - 普通吐槽弹幕自动以滚动弹幕呈现；
   - 云端 **AI 文化梗/彩蛋科普** 自动以**顶部天蓝色置顶弹幕（`【AI科普·...】`）**呈现！
4. 如果播放器只支持直接填写 `.xml` 弹幕链接，可使用：
   ```text
   https://opendanmu-api.opendanmu.workers.dev/v1/episodes/tmdb:2316:s01:e01/xml
   ```

---

## 一、部署你的免费在线同步后端（Cloudflare Workers + D1）

Cloudflare 免费版提供每天 10 万次请求 + 5GB D1 数据库，个人开源项目完全零成本：

```bash
cd server
npm install

# 1. 登录 Cloudflare（浏览器弹出授权确认）
npx wrangler login

# 2. 创建远程 D1 数据库，将输出的 database_id 填入 server/wrangler.toml
npx wrangler d1 create opendanmu-db

# 3. 初始化表结构并写入《The Office S01E01》预置数据
npm run db:init:remote

# 4. 一键部署上线（输出 https://opendanmu-api.<你的子域>.workers.dev）
npm run deploy
```

---

## 二、安装与使用 Chrome 插件

1. 打开 Chrome 地址栏输入 `chrome://extensions/`，开启右上角 **「开发者模式」**。
2. 点击 **「加载已解压的扩展程序」**，选择本项目的 `extension/` 文件夹。
3. 点击浏览器右上角 OpenDanmu 图标，填入你刚部署好的 **Server URL**，点 **「测试连接」** 确认成功并保存。
4. 打开 **[夸克网盘](https://pan.quark.cn/)** 播放《The Office》S01E01，右下角会自动挂载并从云端同步弹幕与 AI 科普卡片！

---

## 路线图（欢迎共建 / PR）

- [x] v0.1：夸克网盘挂载 + 双层渲染 + 时间轴微调 + AI `.srt` 科普生成
- [x] v0.2：Cloudflare Workers + D1 跨平台在线同步后端 + AI 科普全网共享
- [ ] v0.3：基于字幕锚点（`canonical_anchors`）的**自动时间轴对齐算法**
- [ ] v0.4：适配百度网盘、阿里云盘、115 网盘、Netflix / YouTube
- [ ] v0.5：Emby / Jellyfin 插件生态打通

## 合规声明

本项目仅提供视频播放器之上的弹幕渲染、跨平台同步与 AI 伴看辅助层，**不提供、不存储、不索引任何影视资源或网盘分享链接，不内置任何商业平台爬虫**。
