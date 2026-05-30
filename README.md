# Gesture Birthday Cake Wishes

一个使用 React、Three.js、MediaPipe Hands 和 GSAP 构建的手势交互式 3D 粒子生日祝福项目。页面以粒子生日蛋糕为核心，通过摄像头识别手势来控制蛋糕聚合、星尘散开、蜡烛点燃、烟花祝福和生日贺卡展示。

## 项目亮点

- 粒子生日蛋糕：多层蛋糕胚、奶油层、裱花轮廓、草莓/糖珠装饰和多根蜡烛。
- 手势交互：基于 MediaPipe Hands 识别握拳、张开手掌、1/2/3/4 指手势。
- 生日氛围：点燃蜡烛火花、烟花祝福、飘雪粒子、蛋糕周边悬浮粒子。
- 生日贺卡：四指打开/关闭生日贺卡，贺卡周围有粒子悬浮。
- 本地 MediaPipe 资源：手势识别模型文件已放入 `public/mediapipe/hands`，减少外部 CDN 依赖。

## 手势说明

- 允许摄像头权限：用于实时手势识别。
- 握拳：粒子聚合成生日蛋糕。
- 张开手掌：粒子散开成星尘。
- 握拳并移动手部：旋转生日蛋糕。
- 伸出 1 根手指：点燃蜡烛并触发火花。
- 伸出 2 根手指：切换蜡烛点燃/熄灭状态。
- 伸出 3 根手指：触发烟花和生日祝福，5 秒冷却后可再次触发。
- 伸出 4 根手指：打开/关闭生日贺卡。

## 技术栈

- React 18
- TypeScript
- Three.js
- MediaPipe Hands
- GSAP
- Vite

## 快速开始

```bash
npm install
npm run dev
```

本地开发默认地址：

```text
http://127.0.0.1:3000/esture-birthday-cake-wishes-pro/
```

## 打包构建

```bash
npm run build
```

构建产物会输出到 `dist/`。

## 预览构建产物

```bash
npm run preview
```

## GitHub Pages 部署

项目已包含 GitHub Actions 工作流：`.github/workflows/deploy.yml`。

推送到 `main` 分支后，可以在仓库 Settings -> Pages 中选择 GitHub Actions 作为部署来源。部署完成后访问：

```text
https://<your-github-username>.github.io/esture-birthday-cake-wishes-pro/
```

## 项目结构

```text
.
├── App.tsx
├── components/
│   └── GestureTree.tsx
├── index.html
├── index.tsx
├── public/
│   └── mediapipe/hands/
├── styles.css
├── types.ts
├── vite.config.ts
├── package.json
└── .github/workflows/deploy.yml
```

## 自定义文案

生日贺卡和烟花祝福文案位于：

```text
components/GestureTree.tsx
```

搜索以下 ID 即可修改：

- `birthday-card-message`
- `birthday-blessing-text`

## 许可证

MIT
# 🎄 手势控制 3D 粒子圣诞树

一个使用 Three.js、MediaPipe Hands 和 GSAP 构建的交互式 3D 粒子圣诞树，通过手势控制实现丰富的交互效果。

<div align="center">
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MediaPipe-FF6F00?style=for-the-badge&logo=google&logoColor=white" alt="MediaPipe" />
</div>

## ✨ 特性

- 🎨 **华丽的视觉效果**
  - 金色发光粒子系统
  - 多层烟花爆炸效果
  - 飘雪动画
  - 电影级光晕效果（UnrealBloomPass）
  - 树顶闪烁星星

- 🤲 **丰富的手势交互**
  - **握拳**：控制粒子聚合成树形
  - **张开**：粒子散开成星尘
  - **6DOF 控制**：握拳时移动手部旋转树
  - **1 根手指**：切换颜色主题
  - **2 根手指**：开启/关闭飘雪
  - **3 根手指**：触发烟花效果

- 🌲 **真实的树形**
  - 基于 Phyllotaxis（叶序）算法的自然树形
  - 指数轮廓，底部宽顶部尖
  - 分层结构，清晰的层次感
  - 深棕色树干

- ⚡ **高性能**
  - 5000+ 粒子流畅运行
  - 60fps 稳定帧率
  - 优化的物理模拟

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### 运行开发服务器

```bash
npm run dev
```

### 构建生产版本

```bash
npm run build
```

## 🌐 在线部署

### GitHub Pages（已配置自动部署）

项目已配置 GitHub Actions 自动部署到 GitHub Pages。

1. **启用 GitHub Pages**：
   - 进入仓库设置：https://github.com/fuguther/gesture-christmas-tree-2/settings/pages
   - Source 选择：**GitHub Actions**
   - 保存设置

2. **自动部署**：
   - 每次推送到 `main` 分支会自动触发部署
   - 部署完成后，访问：`https://fuguther.github.io/gesture-christmas-tree-2/`

3. **手动触发部署**：
   - 在 GitHub 仓库的 Actions 标签页，选择 "Deploy to GitHub Pages" workflow
   - 点击 "Run workflow" 按钮

### 其他部署选项

#### Vercel（推荐，更简单）

1. 访问 [Vercel](https://vercel.com)
2. 导入 GitHub 仓库
3. 自动检测 Vite 配置，点击部署
4. 完成！会获得一个 `*.vercel.app` 域名

#### Netlify

1. 访问 [Netlify](https://www.netlify.com)
2. 导入 GitHub 仓库
3. Build command: `npm run build`
4. Publish directory: `dist`
5. 部署完成

## 📋 使用说明

1. **允许摄像头权限**：应用需要访问摄像头进行手势识别
2. **握拳**：将手掌握成拳头，粒子会聚合成生日蛋糕形状
3. **张开**：张开手掌，粒子会散开成星尘
4. **旋转控制**：握拳时移动手部，可以旋转生日蛋糕
5. **点燃蜡烛**：伸出 1 根手指（食指）
6. **切换蜡烛**：伸出 2 根手指（✌️）可点燃或熄灭蜡烛
7. **烟花祝福**：伸出 3 根手指触发烟花和生日祝福，祝福会在 3-5 秒后自动消失；再次触发需等待 5 秒
8. **生日贺卡**：伸出 4 根手指打开生日贺卡，贺卡周围有粒子悬浮

## 🛠️ 技术栈

- **Three.js** - 3D 渲染引擎
- **React** - UI 框架
- **TypeScript** - 类型安全
- **MediaPipe Hands** - 手势识别
- **GSAP** - 动画库
- **Vite** - 构建工具

## 📦 项目结构

```
gesture-christmas-tree-2/
├── components/
│   └── GestureTree.tsx    # 主组件（Three.js + MediaPipe）
├── App.tsx                 # React 应用入口
├── index.tsx               # 应用初始化
├── types.ts                # TypeScript 类型定义
├── vite.config.ts          # Vite 配置
└── package.json            # 项目依赖
```

## 🎨 视觉效果

- **粒子着色器**：自定义 GLSL 着色器实现金色发光和闪烁效果
- **后处理**：EffectComposer + UnrealBloomPass 实现电影级光晕
- **物理模拟**：基于 LERP 的重力场和爆炸力
- **多层烟花**：3 层爆炸效果，450+ 粒子，渐变色彩

## 📝 许可证

MIT License

## 🙏 致谢

- Three.js 社区
- MediaPipe 团队
- GSAP 团队
