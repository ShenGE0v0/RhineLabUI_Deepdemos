# 主屏幕安装与离线使用

在支持安装网页应用的浏览器中打开部署后的 **DEEPDEMOS 档案库**。iPhone 或 iPad 可在 Safari 中选择「分享 → 添加到主屏幕」；桌面端可通过浏览器地址栏或菜单安装。

安装或首次打开后保持联网并进入档案阵列，Service Worker 采用**分层缓存策略**：
- **安装期预缓存（≤ 120 个文件）**：应用外壳（`index.html`、`manifest.webmanifest`、`favicon.svg`）、带哈希的 JS/CSS 分包与 3D 卡匣 GLB、模型厂商 SVG、PWA 图标、40 份可下载 TXT 档案与字体/图标许可声明，确保首屏与核心交互离线立即可用。
- **运行时按需缓存**：MiSans `.woff2` 字体分片（随 `unicode-range` 按需拉取）与同源作品封面（`/assets/covers/*`）在首次访问时写入当前版本离线缓存，二次访问与断网时直接命中缓存，避免首次安装即下载未使用的字体分片。

清理网站数据或被系统回收缓存后，重新联网访问即可补齐。

首次进入遵循系统的「减少动态效果」偏好；点击入口或按 `Enter` 直接进入，当前不提供背景音乐。

> 旧 2D HUD 与设置面板已移除，归档态更新横幅保持隐藏；更新或排障请直接使用下方的 `/update.html` 恢复入口。

## 更新与恢复

如果浏览器仍停留在旧版缓存，在同一站点直接访问 `/update.html` 并点击「更新并返回」。恢复页会联网获取最新版本并重新写入离线缓存，同时保留本地已有的偏好设置。

## 本地验证

```sh
npm run build
npm run preview
```

在 HTTPS 或 `localhost` / `127.0.0.1` 的生产预览中访问即可观察 Service Worker 注册与离线缓存；`npm run dev` 开发模式下不注册 Service Worker。缓存标头与静态部署规则见 [Cloudflare Pages 构建与部署](CLOUDFLARE-DEPLOYMENT.md)。
