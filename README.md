# DiffusionNFT vs DiffusionART 深度技术笔记

[在线阅读](https://zjyao36.github.io/diffusion-art-note/) · [原始页面](https://diffusion-art-note.apps.grok.bot/)

这份中文笔记从 DiffusionNFT 的损失函数出发，对照 DiffusionART 的奖励聚合、两步更新和 ODE 信赖域掩码。页面包含五幅可交互的示意图，可调节时间步、组内多样性和漂移角度等参数，观察图形与数值的变化。

## 本地阅读与维护

直接用浏览器打开 `index.html` 即可阅读。正文、公式和内联示意图在 `index.html`，样式在 `assets/note.css`，交互图和目录导航在 `assets/note.js`。公式渲染使用随仓库提供的 KaTeX 0.16.11 与字体，阅读时无需访问外部 CDN。

GitHub Pages 从 `main` 分支根目录发布。两篇论文的入口见 [DiffusionNFT](https://arxiv.org/abs/2509.16117) 和 [DiffusionART](https://arxiv.org/abs/2610.12572)。
