import { createApp } from "vue";

import { uiText } from "@/shared/i18n/locale";
import FeedbackPanel from "./FeedbackPanel.vue";
import { pages } from "./model";
import type { FeedbackPage } from "./model";

const embedded = window.parent !== window;
const parentOrigin = new URL(location.origin);
if (import.meta.env.DEV) parentOrigin.port = "5222";
const source = location.hash.slice(1);
const page = Object.hasOwn(pages, source) ? source as FeedbackPage : null;
document.title = uiText("意见反馈") + " · 平行线";
document.documentElement.classList.toggle("standalone", !embedded);
document.documentElement.classList.toggle("desk-embedded", embedded);

/** 工作台只接收关闭信号，不传表单数据。直接访问且不能关窗时返回主站。 */
function close() {
  if (embedded) {
    window.parent.postMessage("pl:feedback:close", parentOrigin.origin);
    return;
  }
  if (history.length === 1) window.close();
  else history.back();
  window.setTimeout(() => location.replace("/"), 100);
}

createApp(FeedbackPanel, { page, centered: !embedded, onClose: close }).mount("#feedback");
if (embedded) window.parent.postMessage("pl:feedback:ready", parentOrigin.origin);
