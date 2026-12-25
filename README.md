<div align="center">
  <img alt="弹幕任何地方 Danmaku Anywhere" src="./assets/banner-light.png#gh-light-mode-only">
  <img alt="弹幕任何地方 Danmaku Anywhere" src="./assets/banner-dark.png#gh-dark-mode-only">
  <p align="center">
    <a href="https://github.com/Danmaku-Anywhere/danmaku-anywhere/releases">
      <img alt="GitHub Release" src="https://img.shields.io/github/v/release/Danmaku-Anywhere/danmaku-anywhere?style=flat-square&logo=github">
    </a>
    <a href="https://github.com/Danmaku-Anywhere/danmaku-anywhere/actions">
      <img alt="GitHub Actions Workflow Status" src="https://img.shields.io/github/actions/workflow/status/Danmaku-Anywhere/danmaku-anywhere/release.yml?style=flat-square&logo=github">
    </a>
    <a href="https://chromewebstore.google.com/detail/danmaku-anywhere/jnflbkkmffognjjhibkjnomjedogmdpo?hl=zh">
      <img alt="Chrome Web Store Rating" src="https://img.shields.io/chrome-web-store/rating/jnflbkkmffognjjhibkjnomjedogmdpo?style=flat-square&logo=googlechrome&logoColor=yellow">
    </a>    
    <a href="https://addons.mozilla.org/zh-CN/firefox/addon/danmaku-anywhere/">
      <img alt="Chrome Web Store Rating" src="https://img.shields.io/amo/rating/danmaku-anywhere?style=flat-square&logo=firefox&logoColor=orange">
    </a>
    <img alt="QQ群" src="https://img.shields.io/badge/QQ%E7%BE%A4-531237584-blue?logo=qq&style=flat-square">
  </p>
</div>

> 没有弹幕怎么看番？
>
> **弹幕任何地方**是一款开源浏览器扩展，能在 Plex、Emby、Jellyfin、飞牛影视、YouTube 等几乎任何视频网站上显示弹幕，全程在浏览器里完成，无需安装桌面客户端。

**立即安装：** [Chrome 商店](https://chromewebstore.google.com/detail/danmaku-anywhere/jnflbkkmffognjjhibkjnomjedogmdpo?hl=zh) · [Edge 商店](https://microsoftedge.microsoft.com/addons/detail/danmaku-anywhere/alcoddhlgdbhlljlnhckhomdcgbnmanf) · [Firefox 附加组件](https://addons.mozilla.org/zh-CN/firefox/addon/danmaku-anywhere/) · [Android 等其他方式](#installation)

<p align="center">
  <img src="./assets/readme-hero.webp" width="100%" alt="启用自动匹配后，点击下一话，扩展会自动匹配新一集并装填弹幕。">
  <br>
  <sub>启用自动匹配后，点击下一话，扩展会自动匹配新一集并装填弹幕。</sub>
</p>

## 目录

- [快速开始](#quick-start)
- [下载安装](#installation)
- [功能特性](#extension)
- [参与开发](#contributing)
- [许可证](#license)

<a id="quick-start"></a>

## ⚡ 快速开始

1. 安装扩展（见下文“[下载安装](#installation)”）。
2. 打开视频页面，在网页空白处点击右键，勾选“**在此网站启用弹幕任何地方**”，页面会自动刷新。在视频画面或链接上点击右键时，菜单中没有这一项。手机浏览器没有右键菜单，请打开扩展弹窗，点击“**启用**”按钮。
3. 页面左下角附近会出现悬浮按钮，点击即可打开悬浮面板。
4. 在“**搜索番剧**”中搜索番剧，点击正在观看的那一集，弹幕即会装填到视频上。

如需在换集时自动装填弹幕，可在悬浮面板的“**自动化**”中选择 AI（内置，无需设置）或配置 XPath 规则。

请参阅 [说明文档](https://docs.danmaku.weeblify.app/getting-started/) 了解更多详情。

<a id="installation"></a>

## 📥 下载安装

### 桌面端

| 浏览器                    | 安装方式                                                                                                                                                                                                                           |
| :------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chrome / Edge / Opera** | [Chrome 商店](https://chromewebstore.google.com/detail/danmaku-anywhere/jnflbkkmffognjjhibkjnomjedogmdpo?hl=zh) / [Edge 商店](https://microsoftedge.microsoft.com/addons/detail/danmaku-anywhere/alcoddhlgdbhlljlnhckhomdcgbnmanf) |
| **Firefox**               | [Firefox Add-ons](https://addons.mozilla.org/zh-CN/firefox/addon/danmaku-anywhere/)                                                                                                                                                |
| **Safari**                | 不支持                                                                                                                                                                                                                             |

### 移动端

| 系统        | 浏览器                     | 安装方式                                                                                                                                        |
| :---------- | :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Android** | Lemur / Edge Canary        | [下载 .crx/.zip](https://docs.danmaku.weeblify.app/downloads/) 或 [GitHub Release](https://github.com/Danmaku-Anywhere/danmaku-anywhere/releases/latest) |
| **Android** | Firefox                    | [Firefox Add-ons](https://addons.mozilla.org/zh-CN/firefox/addon/danmaku-anywhere/) |
| **iOS**     | Safari / Chrome            | **不支持** (受限于 🍎)                                                                                                                          |

> **预览版**: 想要尝鲜未发布的最新版本，可以在 [下载页面](https://docs.danmaku.weeblify.app/downloads/) 或 [GitHub Release](https://github.com/Danmaku-Anywhere/danmaku-anywhere/releases) 下载安装预览版 (pre-release)。

<a id="extension"></a>

## 🚀 功能特性

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme-matching.webp" width="100%" alt="扩展弹窗中的番剧搜索结果">
      <p><strong>查找弹幕</strong><br>在扩展中搜索番剧，下载指定集数的弹幕。开启自动化后，扩展会识别正在播放的番剧和集数，自动查找并装填弹幕。</p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme-align.webp" width="100%" alt="视频画面上的对齐视图和弹幕密度曲线">
      <p><strong>时间对齐</strong><br>弹幕提前或延后时，可拖动画面上的控件调整时间偏移，也可打开“对齐视图”，拖动弹幕密度曲线进行对齐。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme-style.webp" width="100%" alt="弹幕屏蔽规则列表">
      <p><strong>样式与过滤</strong><br>可调整弹幕的不透明度、字体大小、速度和显示区域，按文本或正则表达式屏蔽弹幕，也可对重复弹幕去重或折叠。</p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme-library.webp" width="100%" alt="弹幕库中按番剧整理的弹幕列表">
      <p><strong>弹幕库</strong><br>下载过的弹幕保存在本机，可关注番剧。支持导入 XML、JSON、ZIP 文件或整个文件夹，也可导出为 XML 或备份文件。</p>
    </td>
  </tr>
</table>

- **弹幕源**：默认可用弹弹play，也可添加兼容弹弹play API 的服务器，或从弹幕源目录导入其他来源。
- **只需浏览器**：无需桌面客户端，支持扩展的安卓浏览器也能使用。
- **分段视频**：一集被拆成几段视频时，开启“分段模式”，弹幕会接着上一段继续播放。

<a id="contributing"></a>

## 🧑‍💻 参与开发

欢迎任何形式的贡献！包括但不限于代码、美术资源、文档。

如果您对项目开发感兴趣，请查阅 [开发文档](https://docs.danmaku.weeblify.app/development/structure/)。

<a id="credits"></a>

## ❤️ 美术资源

### 吳都行

### 猫与白月（[B 站](https://space.bilibili.com/220694183)）

<a id="license"></a>

## 📝 许可证

本项目的每个包都有自己的许可证。基本上，除了 **danmaku-anywhere** 扩展为 AGPL，其他包都是 MIT 许可证。

详情请查看 [许可证](LICENSE)。