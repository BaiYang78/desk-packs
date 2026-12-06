# 桌面美化应用 · 主题包仓库

这个仓库只放**包本体**，不放代码。应用启动时只读一个 `registry.json`（几 KB），
列表里每一项都有名字、作者、体积、缩略图；用户点「下载」才去取本体。

所以：**不下载就真的不落地**，用户看到的列表也不会是空的。

## 为什么每个包只有一个文件

| 包类型 | 本体 | 为什么这样切 |
|---|---|---|
| 主题 `theme` | `tokens.json`（CSS 变量键值对） | 纯文本，一次请求，改一个色值就是一套新皮肤 |
| 图标包 `iconpack` | `icons.svg`（SVG symbol sprite） | 一次请求拿全部图标，不用解压几百个文件 |
| 壁纸 `wallpaper` | 单张图（`wall.svg` / `.jpg` / `.webp`） | 图片本身就是单文件 |

**没有 zip，没有解压，没有白名单** —— 客户端下载后只需校验一个 sha256。
包里也不允许出现 `.exe` / `.dll` / `.js`，所以「下载」这件事不需要安全模型。

## 目录结构

```
packs-repo/
├── registry.json                  ← 自动生成，客户端唯一要读的文件
├── themes/
│   └── nord-drift/
│       ├── pack.json              ← 元数据（名称/作者/版本/描述/配色）
│       ├── tokens.json            ← 本体：CSS 变量
│       └── thumb.webp             ← 可选：没有就用 palette 现画
├── iconpacks/
│   └── lucide-line/
│       ├── pack.json
│       └── icons.svg              ← 本体：sprite
├── wallpapers/
│   └── misty-ridge/
│       ├── pack.json
│       └── wall.svg               ← 本体：图片
├── schema/pack.schema.json        ← pack.json 的字段约束
└── tools/build-registry.mjs       ← 扫描目录 → 生成 registry.json
```

## 加一个包（三步）

1. 在 `themes/`、`iconpacks/`、`wallpapers/` 下新建目录，目录名就是包 id。
2. 写 `pack.json`（照抄隔壁那个改），把本体文件放进去。
3. 跑一次：

```bash
node tools/build-registry.mjs
```

它会算出每个本体的字节数和 sha256，重写 `registry.json`。
如果 `pack.json` 缺字段、id 重复、`file` 指向的文件不存在，脚本会直接报错，不会生成半成品清单。

## 推到 GitHub

仓库建好后，把 CDN 前缀换成你自己的（`OWNER` / `REPO` 换成实际值）：

```bash
PACK_BASE=https://cdn.jsdelivr.net/gh/OWNER/REPO@main node tools/build-registry.mjs
```

然后：

```bash
git init
git add -A
git commit -m "init pack registry"
git branch -M main
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

推送时会要凭据。**GitHub 已经不允许用账号密码推送**（2021 年起），只能用下面两种之一：

- **PAT**：Settings → Developer settings → Personal access tokens → Fine-grained tokens，
  只勾这一个仓库的 `Contents: Read and write`，有效期设短一点。推送时用户名填 GitHub 用户名、密码栏填 PAT。
- **SSH**：把 `~/.ssh/id_ed25519.pub` 加到 GitHub → SSH and GPG keys，remote 用 `git@github.com:OWNER/REPO.git`。

### 为什么用 jsDelivr 而不是 raw.githubusercontent.com

| | jsDelivr | raw.githubusercontent.com |
|---|---|---|
| 国内访问 | 通常可用 | 经常连不上 |
| 缓存 | 有 CDN 缓存，快 | 无 |
| 限速 | 宽松 | 较严 |

代价是 jsDelivr 有缓存延迟（改完要等几分钟，或加 `?v=版本号` 强刷）。
如果以后量大了，把 `base` 换成自己的对象存储即可 —— 只改这一个字段。

## 客户端怎么用这份清单

```
GET  <base>/registry.json          → 列表页（只缓存这个 + 缩略图）
GET  <entry.url>                   → 用户点「下载」时才请求
sha256(body) === entry.sha256      → 不一致就丢弃并提示
```

`registry.json` 里的 `base` 字段可以整体替换，方便换源 / 走镜像 / 本地调试。

## 本地调试

```bash
node tools/build-registry.mjs
npx serve .        # 或者 python -m http.server
```

把 `PACK_BASE` 指向 `http://localhost:3000` 再生成一次，应用就能连本地仓库跑完整流程。

## 许可

包内容由各作者自负其责。提交 PR 即表示你有权分发其中的素材。
本仓库只接受数据文件，不接受任何可执行代码。
