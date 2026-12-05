# 汇率转换 · FX Static

**纯静态、零构建、零后端依赖的汇率转换工具。** 一个 `public/` 目录即可托管，`npx serve public` 就能跑，可部署到 Cloudflare Pages 或 GitHub Pages。

> 同系列另一版本：[汇率转换 · 动态版（fx-dynamic）](https://github.com/MinaMiKune/fx-dynamic) —— 自托管 Node.js + SQLite + SSE 版本，需要服务器。

- 代码仓库：<https://github.com/MinaMiKune/fx-static>
- 姊妹仓库（动态版）：<https://github.com/MinaMiKune/fx-dynamic>
- 许可证：[MIT](LICENSE) © 2026 MinaMiKune

---

## 1. 本版定位与适用人群

本版是一个**纯前端单页应用**：没有框架、没有打包步骤、没有 npm 依赖、没有数据库、没有自有服务器。所有逻辑都写在 `public/assets/app.js`（1625 行原生 JS）与 `public/assets/styles.css`（721 行）里，`public/index.html` 只有 174 行结构。

数据直接来自公开免费接口；可选的 Cloudflare Pages Functions 只是**上游代理**（加一层边缘缓存），不存任何数据。

**适合这样的你：**

- 想公开分享一个开箱即用的汇率查询/换算小工具，最好能贴个链接就发出去；
- 没有服务器，也不想为一个小工具付费用服务器、学 Docker、配 Nginx 和证书；
- 只需要「打开页面时能用」，不需要后台常驻服务或跨设备账号；
- 想把它嵌进自己的主页、导航站、博客侧栏。

---

## 2. 功能清单

以下功能均在代码中真实实现。

### 换算

- 实时汇率换算，输入金额即时出结果；快捷金额 100 / 500 / 1,000 / 5,000 / 10,000。
- 一键互换源货币与目标货币（快捷键 `S`）。
- 汇率精度按量级自适应（小额显示更多小数位）。

### 币种

- 覆盖上游 `open.er-api.com` 返回的全部有效 3 位货币代码（约 166 个，含 ZWG / ZWL / SDG 三个数据存疑项，**本版未做下架**）。
- 30 个常用币种在下拉框中置顶；内置 49 个常用币种的中文名，其余优先用浏览器 `Intl.DisplayNames` 兜底，仍无译名时显示 ISO 代码。
- 数据源降级时（只剩 ECB 30 种），只用这 30 种刷新对应币种，其余币种沿用缓存里的旧值，顶栏同时显示「数据不完整」，不会把 166 种静默打回 30 种。
- 降级时沿用的旧值不区分年龄（只标记为非新鲜），「更新于」显示的是**最近一次全量成功**的时间；缓存整体仍以该时间为起点、3 天后丢弃。

### 收藏与多币种

- **收藏货币对**：点击汇率行左侧星标收藏，下方出现快捷切换标签，可单独删除（上限 12）。
- **多币种换算**：同一笔金额同时换算为多组货币，默认 6 组（CNY / EUR / JPY / GBP / HKD / KRW），可自由增删，上限 20（添加第 21 组会被拒绝并提示）。
- 清空多币种列表后刷新仍保持为空，不会恢复默认 6 组。

### 历史走势

- 区间 7 / 30 / 90 / 365 天。
- Canvas 手绘折线图（DPR 适配、渐变面积、悬停查看单日汇率），未使用 Chart.js。
- 展示区间涨跌幅、区间最高/最低、交易日数量。
- 历史来自 Frankfurter / ECB，**仅覆盖 30 种主要货币**；非 ECB 币种会提示「暂无免费历史数据」。

### 汇率提醒

- 设定「货币对 + 条件（高于 / 低于）+ 目标汇率」。
- **页面打开时**：拿到新汇率后检查一次；之后每 5 分钟随轮询再检查。**只有本轮实际更新的币种参与判定**——缓存值（最长 3 天）与降级时沿用旧值的币种只展示、不触发，提醒行会标注「缓存值（不参与判定）」。
- 触发时：页内 toast 提示；已授权时同时发浏览器通知（Notification API）。
- 上限 20 条，可标记为已触发，可删除。

### 本地持久化与离线

- `localStorage` 保存：主题、金额、货币对、时间区间、收藏、多币种、提醒。
- 汇率结果缓存 3 天（起点为最近一次全量成功），读出时会做结构校验（写坏的缓存会被丢弃而不是搞坏界面）。
- 顶栏标识按实际情况区分：真断网且有缓存「离线 · 数据来自缓存」、真断网且无数据「离线 · 无法获取汇率」、有网但上游失败且有缓存「请求失败 · 数据来自缓存」、有网但上游失败且无数据「汇率获取失败」、上游只覆盖部分币种「数据不完整 · …」；若手上的数据本身是降级产物，失败文案会追加「（部分币种为旧值）」，不丢失「不完整」信息。

### 界面

- 深浅色主题：跟随系统或手动切换，首屏有预置脚本避免闪烁（`theme-color` 同步）。
- 响应式布局，移动端可用（含 `viewport-fit=cover` 适配）。
- 基础无障碍：区间按钮带 `role="tab"` / `aria-selected`，图表 `aria-label` 随货币对与区间更新，提醒列表 `aria-live`；禁用 JavaScript 时隐藏空壳、只显示 `<noscript>` 提示（并按深色兜底渲染）。

---

## 3. 能力边界（本版做不到什么）

写清楚这些，比列功能更有用：

| 做不到 | 原因 / 说明 |
| --- | --- |
| **关掉页面后继续提醒** | 提醒是纯前端轮询，关闭标签页即停止，没有任何后台进程、推送服务、邮件或 Webhook 通道。不适合做「离开电脑也要知道」的值守告警。 |
| 分钟级行情 | 上游按日更新，5 分钟轮询只是「检查是否有新数据」，不是 tick 级报价。 |
| 非 ECB 币种的历史走势 | 免费历史源只覆盖 30 种主要货币，其余币种图表区只会给出提示。 |
| 账号、登录、跨设备同步 | 所有偏好都在本机 `localStorage` 里，换设备/换浏览器就是从零开始，清缓存即丢。 |
| 服务端存储 | 没有数据库，收藏与提醒不落盘到任何服务器，别人（或另一台设备）看不到。 |
| 服务端渲染 / SEO 友好的静态 HTML 内容 | 页面是空壳 + JS 渲染，汇率数字不在 HTML 源码里。 |
| 多用户、并发、权限 | 没有用户概念。 |
| 后台定时任务 | 没有 Cron / Worker，一切计算发生在浏览器。 |

> 如果你需要「服务端持久化 + SSE 推送到已打开页面 + 163 币种实时牌价（近一年日线只覆盖约 30 种 ECB 货币，其余随本站运行逐日积累）+ 自托管」，请看[动态版](https://github.com/MinaMiKune/fx-dynamic)。但也要清楚：它需要一台服务器、Docker、Nginx 反代与 HTTPS、定期备份，而且**同样不支持关机/关页后的离线告警**（详见下文对比）。

---

## 4. 与动态版的对比

| 维度 | 静态版（本仓库） | [动态版 fx-dynamic](https://github.com/MinaMiKune/fx-dynamic) |
| --- | --- | --- |
| 架构 | 纯静态 SPA，原生 JS，无框架无构建 | Node.js ≥ 22.5 单进程，`node:http` + `node:sqlite`，SSR 直出 + 原生 JS 增强，零 npm 依赖、无构建 |
| 部署 | 静态托管：Cloudflare Pages / GitHub Pages / 任意静态服务器 | Dockerfile + docker-compose，需 Nginx 反代与 HTTPS |
| 后端依赖 | 无（可选 Cloudflare Pages Functions 仅做上游代理） | 必需，Node 单进程常驻 |
| 数据存储 | 浏览器 `localStorage`（汇率缓存 3 天） | 服务端 SQLite（WAL）：`latest` / `daily`（400 天）/ `ticks`（3 天）/ `watchlist` / `alerts` / `events` |
| 币种 | 上游全部有效代码（约 166，含 3 个存疑项未下架） | 163（下架 ZWG / ZWL / SDG） |
| 历史 | 7 / 30 / 90 / 365 天，仅 ECB 30 种 | 1D（15 分钟一个点）/ 7D / 30D / 90D / 1Y；ECB 首启回填约 255 天，非 ECB 货币对靠本站运行后逐日积累 |
| 提醒 | 前端轮询：页面打开时检查 + 每 5 分钟一次，页内 toast + 浏览器通知；上限 20 | 服务端判定：创建时判定一次，之后每轮采集（默认 15 分钟）比对，命中经 SSE 推给**当前已连接的页面** + 浏览器通知；按设备 cookie 隔离；无断线补发；上限 20 |
| 实时性 | 页面打开时拉取，之后 5 分钟轮询（上游按日更新） | SSE 推送（非 WebSocket），25 秒心跳，推送到已连接页面；上游仍按日更新，15 分钟轮询是「保鲜」 |
| 多端 | 无同步，各端各自独立 | 自选/提醒存服务端并按设备 cookie 隔离，仍**不是**账号体系、不支持跨设备同步 |
| 离线 | 支持：断网读缓存并提示 | **不支持**：SSR 依赖服务器，无 Service Worker，断网即不可用 |
| 运维成本 | 接近零：传文件即上线 | 需要：服务器、Docker、Nginx（SSE 必须 `proxy_buffering off`）、证书续期、在线备份、日志巡检；SSE 上限 500 连接且单实例内存态，**多副本不支持** |
| 附加能力 | — | 统一行情板（固定 8 个货币对）、写操作频控（30 次/分钟/设备）、请求体 64 KB 上限、`scripts/backup.mjs` 在线备份 |

### 两版的共同点（避免误会）

- **上游完全相同**：实时都是 `open.er-api.com`，历史与兜底都是 Frankfurter / ECB。两版不是两套独立报价，数值可能因抓取时点不同有细微差异。
- **都不提供分钟级行情**：上游按日更新。
- **都没有账号系统、没有跨设备同步**。
- **提醒都只在页面/连接存在时送达**：静态版靠页面轮询，动态版靠 SSE 连接；都不适合关机、关页后的值守告警。
- 两个仓库**彼此独立**：不共享数据库或配置，也不支持互相同步数据。

---

## 5. 推荐场景与选择建议

### 选本版（静态版）

- 要公开分享一个链接，最好零成本、零运维；
- 只需要「打开页面就能查、能换、能看走势」；
- 想嵌进个人主页、导航站、内网静态目录；
- 能接受提醒仅在页面打开时生效，历史只覆盖 30 种货币。

### 选动态版

- 要自托管，把自选与提醒持久化在**自己的服务器**上；
- 需要统一的行情板与 163 币种实时牌价（约 30 种 ECB 货币有近一年日线，其余历史随本站运行逐日积累）；
- 需要把自选/提醒存在服务端，并在命中时通过 SSE 推送到已打开的页面（推送发生在每轮采集之后，默认 15 分钟一次，不是秒级报价）；
- 有服务器且愿意承担 Docker、Nginx/HTTPS、备份与单实例约束的运维成本。

### 什么情况**不要**选本版

- 你要的是「跌破就发邮件/发微信通知我」——两版都做不到，本版更做不到；
- 你需要历史数据覆盖全部 166 个币种；
- 你需要多人共用一份自选列表或账号同步；
- 你的使用场景是无人值守的后台监控。

> 不要为了「功能更全」盲目选动态版：它需要持续运维。也不要指望静态版承担后台告警。两版可以并存，但互不通信。

---

## 6. 快速开始与部署

### 6.1 本地预览（最快）

```bash
# 方式一：任意静态服务器
npx serve public
# 方式二
python -m http.server 8080 --directory public
```

浏览器打开提示的地址即可。此模式没有同源代理，前端会自动直连公开 API（两者都允许跨域）。

### 6.2 Cloudflare Pages（推荐，带 Functions）

带 `functions/` 边缘代理，API 有 CDN 缓存，国内访问更稳。

**方式 A — 命令行**

```bash
npx wrangler login
npx wrangler pages deploy
```

首次部署按提示创建项目，几分钟后拿到 `https://<项目名>.pages.dev`。

> `wrangler.toml` 里的项目名是 `fx-converter`；若希望 pages.dev 子域与仓库名 `fx-static` 一致，部署前先改该字段。

**方式 B — Git 集成**

1. 把仓库推到 GitHub / GitLab；
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git；
3. 构建命令**留空**，输出目录填 **`public`**；
4. 保存并部署（`functions/` 会自动识别，无需额外配置）。

**本地带 Functions 调试**

```bash
npx wrangler pages dev
```

### 6.3 GitHub Pages（无 Functions）

仓库内已含 `.github/workflows/deploy.yml`：

1. 仓库推到 GitHub，默认分支为 `main`；
2. Settings → Pages → Source 选 **GitHub Actions**；
3. 推送到 `main` 即自动发布，地址形如 `https://<用户名>.github.io/fx-static/`。

此时没有 `/api/*` 同源代理，前端第一次请求 `/api/rates` 必然 404（控制台会有一条红色请求失败日志，属**预期**），随后自动改走公开 API，功能不受影响（只是少了边缘缓存，且同一会话内 5 分钟内不再重试代理）。

> 注意：`public/_headers` 是 Cloudflare Pages 的响应头配置，GitHub Pages 不识别，属于无副作用的多余文件。
>
> 首次推送时若仓库尚未启用 Pages，Actions 会失败一次（configure-pages 报 "Get Pages site failed"）。完成上面第 2 步后，到 Actions 里对那次运行点 Re-run 即可变绿。

---

## 7. 目录结构

```
fx-static/
├─ public/                      # 纯静态产物，直接托管这个目录
│  ├─ index.html                # 174 行，页面骨架
│  ├─ assets/
│  │  ├─ app.js                 # 1625 行，全部逻辑（原生 JS IIFE）
│  │  └─ styles.css             # 721 行，含深浅色主题变量
│  └─ _headers                  # Cloudflare Pages 安全响应头 + 资源缓存
├─ functions/api/               # Cloudflare Pages Functions（可选，仅代理）
│  ├─ rates.js                   # GET /api/rates    实时汇率代理（s-maxage 1800）
│  └─ history.js                 # GET /api/history  历史走势代理
├─ wrangler.toml                # Pages 项目配置（输出目录 public）
├─ .github/workflows/deploy.yml # GitHub Pages 自动发布
├─ LICENSE
└─ README.md
```

---

## 8. 技术说明

- **运行时依赖：0**。无 npm install、无 CDN 引用、无字体外链。
- **图表**：Canvas 2D 手绘，含 DPR 适配、渐变面积、悬停 tooltip 与十字线。
- **安全**：
  - 所有外部数据渲染走 `textContent`，不拼 `innerHTML`，无注入面；
  - `public/_headers` 设置 `X-Content-Type-Options`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy` 等安全头；
  - Functions 使用 `AbortSignal.timeout` 控制上游超时（rates 8s、history 12s），并设置 `s-maxage` 边缘缓存（rates 1800s、history 21600s），失败时返回结构化 JSON 错误。
- **降级链**：同源 `/api/rates` → `open.er-api.com` → `api.frankfurter.dev`；任一环节失败自动落到**下一个**（同源代理失败后 5 分钟内跳过，之后自动重试），全部失败则用 3 天内缓存。兜底源只覆盖 30 种币种时，仅刷新这 30 种、其余沿用缓存，避免列表塌缩。
- **隐私**：除可选的边缘代理外，没有自有服务器；偏好仅存本机 `localStorage`，不上报任何统计。

---

## 9. 数据来源

| 用途 | 上游 | 说明 |
| --- | --- | --- |
| 实时汇率 | `open.er-api.com` | 免费、无需密钥，约 166 个货币代码，**按日更新** |
| 兜底汇率 | `api.frankfurter.dev` | ECB 参考汇率，30 种主要货币，工作日更新 |
| 历史走势 | `api.frankfurter.dev` | 同上，ECB 官方参考汇率 |

数据仅供参考，不构成任何交易建议。

---

## 10. 许可证

[MIT](LICENSE) © 2026 MinaMiKune
