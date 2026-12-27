import "./base.css";
import { createApp } from "vue";
import Game from "virtual:single-game";

// 入口只挂载当前玩法；目录、账号、路由和其他游戏均不参与启动。
createApp(Game).mount("#app");
