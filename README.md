# ORCA — 粒子虎鲸

一个在浏览器里运行的 3D 粒子动画。程序从 FBX 虎鲸模型的表面采样生成粒子，再通过 GLSL 顶点着色器模拟游动和摆尾。

## 本地运行

在仓库根目录启动 HTTP 服务：

```sh
python3 -m http.server 8000
```

打开 [http://localhost:8000](http://localhost:8000/)。拖动可旋转视角，滚动鼠标滚轮可缩放。页面通过 CDN 加载 Three.js，需要联网并使用支持 WebGL 的浏览器。

## 文件

- `index.html` 是网页入口。
- `script.js` 负责加载模型、生成粒子并渲染动画。
- `styles.css` 定义页面样式。
- `assets/killer_whale.fbx` 是虎鲸模型。
