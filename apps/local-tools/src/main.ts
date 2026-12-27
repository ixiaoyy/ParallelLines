import { mountBrowserApp } from "../../browser-site/mount";
import App from "./App.vue";
import { router } from "./router";

mountBrowserApp(App, router, "localToolsSite");
