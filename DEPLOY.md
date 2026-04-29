# 考研加油站 - 部署指南

## 🚀 一键部署到 GitHub Pages（免费公网访问）

### 前提
- 有一个 GitHub 账号（没有就去 [github.com](https://github.com) 注册）
- 安装了 Git（[下载地址](https://git-scm.com/downloads)）

### 步骤

#### 1. 在 GitHub 上创建仓库
1. 打开 [github.com/new](https://github.com/new)
2. 仓库名填 `kaoyan-tool`（或任意名称）
3. 选择 **Public**
4. 点击 **Create repository**

#### 2. 推送代码
在本项目文件夹打开终端，执行：

```bash
git init
git add .
git commit -m "考研加油站 v2.0 - 移动端适配"
git branch -M main
git remote add origin https://github.com/你的用户名/kaoyan-tool.git
git push -u origin main
```

#### 3. 开启 GitHub Pages
1. 进入仓库页面 → **Settings** → **Pages**
2. Source 选择 **Deploy from a branch**
3. Branch 选择 **main**，文件夹选 **/ (root)**
4. 点击 **Save**

#### 4. 等待 1-2 分钟后访问
```
https://你的用户名.github.io/kaoyan-tool/
```

手机扫码即可访问，支持添加到主屏幕作为 App 使用！

---

## 📱 添加到手机主屏幕

### iPhone (Safari)
1. 用 Safari 打开上面的链接
2. 点底部 **分享按钮** (↑)
3. 选择 **添加到主屏幕**
4. 确认即可，图标会出现在桌面

### Android (Chrome)
1. 用 Chrome 打开链接
2. 点击地址栏右侧 **三点菜单**
3. 选择 **添加到主屏幕** 或 **安装应用**
4. 确认即可

---

## 🔄 更新部署
修改代码后：
```bash
git add .
git commit -m "更新说明"
git push
```
GitHub Pages 会在 1-2 分钟内自动更新。

---

## 📂 文件说明
| 文件 | 说明 |
|------|------|
| `index.html` | 主页面 |
| `styles.css` | 样式（移动端优先） |
| `app.js` | 核心逻辑 |
| `manifest.json` | PWA 配置 |
| `sw.js` | Service Worker（离线缓存） |
| `icon-192.png` | PWA 图标 192x192 |
| `icon-512.png` | PWA 图标 512x512 |
