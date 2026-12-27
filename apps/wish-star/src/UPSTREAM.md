# 许愿星场景来源

[SUertee/3d-interactive-christmas-tree](https://github.com/SUertee/3d-interactive-christmas-tree/tree/c5cf20085ec9c9a491b9c07a4f728d6c89abe87e)，Copyright (c) 2025 Harry Xu。许可见相邻 `LICENSE.upstream`；Web 产物同时携带 `/licenses/wish-tree-upstream.txt`。

- `upstream-geometry.ts`：移植 `utils/geometry.ts` 的树粒子和螺线路径生成。
- `upstream-shaders.ts`：保留 `components/TreeSystem/Shaders.ts` 的树叶、金色光带着色器。
- `scene.ts`：将上游 `Foliage`、`Ribbon`、`Snow`、`CameraRig` 对应的粒子、雪、光带采样和镜头跟随改接原生 Three.js；未导入原项目照片、配乐、摄像头或后端服务。

`/wish-tree` 是本地样片。挂件和照片只留在本次页面，刷新后不保留；拆信日仅模拟界面，不是真实封存。播放沿用[礼盒版](../../wish-tree/README.md)的同源资源，不另打包。
