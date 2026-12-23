import { createApp } from "vue";
import { VueQueryPlugin } from "@tanstack/vue-query";
import { queryClient } from "@management";
import App from "./App.vue";
import { router } from "./router";
import "./admin.scss";

// 管理中心没有公开站初始化、访客流量采集或论坛通知轮询。
createApp(App).use(VueQueryPlugin, { queryClient }).use(router).mount("#app");
