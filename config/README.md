# Site Config 说明

页面内容统一放在 `config/site-config.json`，改完刷新即可。`index.html` 里有一份同样的默认文案，只在配置读取失败或浏览器禁用脚本时显示。

所有字段都是纯文本，不支持 HTML。

| 字段 | 作用 |
| --- | --- |
| `site` | 页面语言、标题、description、keywords |
| `profile.greeting` / `headline` | 首屏大标题的第一行 / 第二行 |
| `profile.quote` / `bio` | 大图下面的题记 / 一句话介绍 |
| `profile.closing` | 「联系我」标题下面那句话 |
| `entries` | 四个入口，见下 |
| `keys.pgp` | PGP 公钥指纹，40 位十六进制，不带空格 |
| `socialLinks` | 联系方式，见下 |
| `tags` | 「换个标签」的标签池，第一个是默认显示的 |
| `footer` | 页脚备案号的文字和链接 |

## `entries`

每一项有 `label`、`desc`、`url`，以及 `art`（网点小画的样式）：

- `blog`：一行行的字
- `run`：跑道
- `photo`：光圈
- `memos`：雨落水面

小画的代码在 `source/home.js` 的 `ART` 里。

## `socialLinks`

每一项有 `label`、`url`、`iconClass`、`newTab`。图标用 [Font Awesome](https://fontawesome.com/icons) 的 class，例如 `fa-brands fa-github fa-fw`。

## 更换 PGP 公钥

三处要一起改，否则访客核对会失败：

1. 根目录的 `pgp.asc`：`gpg --armor --export <指纹> > pgp.asc`
2. `keys.pgp`，以及 `index.html` 里的默认指纹
3. GitHub 账号里的 GPG key（页面会让访客去那里对照）
