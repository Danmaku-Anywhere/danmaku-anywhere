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
> **弹幕任何地方**是一款开源浏览器扩展，能在 Plex、Emby、Jellyfin、飞牛影视、YouTube 等几乎任何视频网站上显示弹幕。它会从弹弹play、B 站等来源自动搜索并匹配你正在看的视频的弹幕，全程在浏览器里完成，无需安装桌面客户端。

**立即安装：** [Chrome 商店](https://chromewebstore.google.com/detail/danmaku-anywhere/jnflbkkmffognjjhibkjnomjedogmdpo?hl=zh) · [Edge 商店](https://microsoftedge.microsoft.com/addons/detail/danmaku-anywhere/alcoddhlgdbhlljlnhckhomdcgbnmanf) · [Firefox 附加组件](https://addons.mozilla.org/zh-CN/firefox/addon/danmaku-anywhere/) · [Android 等其他方式](#installation)

## 目录

- [快速开始](#quick-start)
- [下载安装](#installation)
- [功能特性](#extension)
- [参与开发](#contributing)
- [许可证](#license)

<a id="quick-start"></a>

## ⚡ 快速开始

1. 安装扩展（见下文）。
2. 打开视频网站（如 Plex）。
3. 右键网站空白处，选择“为当前网站添加配置”
4. 点击网站左下角的扩展图标，让它自动匹配或搜索弹幕。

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
| **Android** | Kiwi / Lemur / Edge Canary | [下载 .crx/.zip](https://docs.danmaku.weeblify.app/downloads/) 或 [GitHub Release](https://github.com/Danmaku-Anywhere/danmaku-anywhere/releases/latest) |
| **iOS**     | Safari / Chrome            | **不支持** (受限于 🍎)                                                                                                                          |

> **预览版**: 想要尝鲜未发布的最新版本，可以在 [下载页面](https://docs.danmaku.weeblify.app/downloads/) 或 [GitHub Release](https://github.com/Danmaku-Anywhere/danmaku-anywhere/releases) 下载安装预览版 (pre-release)。

<a id="extension"></a>

## 🚀 功能特性

- **在你常用的站点看弹幕**：支持 Plex、Emby、Jellyfin、飞牛影视等自托管媒体服务器，YouTube、Crunchyroll 等流媒体平台，以及其他视频网站。
- **自动帮你找弹幕**：根据正在播放的视频自动搜索弹幕，可自定义匹配规则或使用 AI 匹配，也会自动关联同名的本地弹幕文件。
- **多个弹幕源可选**：支持弹弹play、B 站、腾讯、MacCMS (Vod)，以及兼容弹弹play API 的服务，如 [danmu-api](https://github.com/huangxd-/danmu_api)。
- **一个浏览器就够了**：无需桌面客户端，支持扩展的 Android 浏览器也能用。
- **弹幕文件随时导入导出**：可以导入本地 `.xml` 弹幕文件，也可以把看过的弹幕导出为 `.xml` 文件。

### 效果截图

<video src="https://github.com/user-attachments/assets/c5df8221-4381-4d58-9f88-3ca73a1431bb"></video>

<details>
<summary>点击展开截图</summary>

**Plex**

![Plex](./assets/screenshot_plex.png)

**Jellyfin**

![Jellyfin](./assets/screenshot_jellyfin.png)

**YouTube**

![YouTube](./assets/screenshot_youtube.png)

</details>

<br/>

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