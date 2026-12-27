<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue";
import { ArrowLeftOutlined, MoreOutlined } from "@ant-design/icons-vue";
import type { ExposeParam, ToolbarNames } from "md-editor-v3";
import DOMPurify from "dompurify";

import { resolveApiAssetUrl } from "@/shared/api/client";
import { currentLocale, uiText } from "@/shared/i18n/locale";
import { loadMarkdownEditor, loadMarkdownEditorWhenIdle } from "@/shared/lib/loadMarkdownEditor";
import { useMediaQuery } from "@/shared/lib/useMediaQuery";
import { articleTools, headingShortcut, postTools } from "../articleFormatting";
import ArticleHeadingTools from "./ArticleHeadingTools.vue";

const props = defineProps<{
  article: boolean;
  editing?: boolean;
  disabled: boolean;
  upload: (files: File[], callback: (images: string[]) => void) => Promise<void>;
}>();
const text = defineModel<string>({ required: true });
// 新发文直接载入，原位编辑沿用已有的空闲调度。普通读帖不引入编辑器分包。
const MdEditor = defineAsyncComponent(props.editing ? loadMarkdownEditorWhenIdle : loadMarkdownEditor);
const NormalToolbar = defineAsyncComponent(() => import("md-editor-v3").then(module => module.NormalToolbar));
const editor = ref<ExposeParam | null>(null);
const compact = useMediaQuery("(max-width: 760px)");
const expanded = ref(false);
const preview = ref(false);
const footers: [] = [];

// 数字对应下方插槽：0 标题、1 更多、2 预览。手机常用操作固定一行，展开后保留所有原有工具。
const tools = computed<ToolbarNames[]>(() => {
  if (!compact.value) return props.article ? articleTools : postTools;
  if (preview.value) return [2, "fullscreen"];
  const basic: ToolbarNames[] = props.article ? [0, "bold"] : ["bold", "italic", "quote"];
  basic.push("unorderedList", 1, 2);
  if (!expanded.value) return basic;
  return [...basic, ...postTools.filter(item => item !== "=" && item !== "preview" && !basic.includes(item))];
});

watch(editor, instance => {
  if (!instance) return;
  instance.on("preview", visible => {
    preview.value = visible;
    expanded.value = false;
  });
  if (props.editing) instance.focus("end");
}, { flush: "post" });

/** 上传后沿用同一预览入口；返回编辑保留原选区和撤销记录。 */
function togglePreview(visible: boolean) {
  editor.value?.togglePreview(visible);
  // 手机预览期间输入列被隐藏，等视图切回后再恢复光标，避免焦点停在已卸载的按钮上。
  if (!visible) void nextTick(() => editor.value?.getEditorView()?.focus());
}
/** 只对仍与预览一致的正文补分隔空格，保留选区、撤销记录和原有草稿保存逻辑。 */
function applySpacing(source:string, positions:number[]) {
  const view=editor.value?.getEditorView();
  if (!view || props.disabled || view.composing || view.state.readOnly ||
      !positions.length || view.state.doc.toString()!==source) return;
  const changes=view.state.changes(positions.map(from=>({ from,insert:" " })));
  view.dispatch({changes,selection:view.state.selection.map(changes,1),userEvent:"format.spacing"});
  view.focus();
}
defineExpose({ togglePreview, applySpacing });

/** 保留原编辑器对预览 HTML 的清洗，不把预览结果作为发布正文。 */
function sanitizeEditorHtml(html: string) {
  return DOMPurify.sanitize(html, { ADD_ATTR: ["target", "rel"] });
}
</script>

<template>
  <MdEditor
    ref="editor"
    v-model="text"
    :class="compact && preview ? 'preview-active' : compact && expanded ? 'tools-expanded' : ''"
    :language="currentLocale"
    theme="light"
    preview-theme="github"
    code-theme="atom"
    :preview="false"
    :footers="footers"
    :toolbars="tools"
    :sanitize="sanitizeEditorHtml"
    :transform-img-url="resolveApiAssetUrl"
    :disabled="disabled"
    :no-katex="true"
    :no-mermaid="true"
    :no-img-zoom-in="true"
    :show-code-row-number="false"
    :placeholder="uiText(editing ? '编辑内容' : '正文')"
    @keydown.capture="article && !disabled && headingShortcut($event, editor)"
    @onUploadImg="upload"
  >
    <template #defToolbars>
      <ArticleHeadingTools :editor="editor" />
      <NormalToolbar
        key="more"
        :title="uiText('更多格式')"
        :aria-label="uiText('更多格式')"
        :aria-expanded="expanded"
        @mousedown.prevent
        @click="expanded = !expanded"
      >
        <MoreOutlined aria-hidden="true" :rotate="90" />
      </NormalToolbar>
      <NormalToolbar
        key="preview"
        class="preview-toggle"
        :title="uiText(preview ? '返回编辑' : '预览')"
        :aria-label="uiText(preview ? '返回编辑' : '预览')"
        @click="togglePreview(!preview)"
      >
        <ArrowLeftOutlined v-if="preview" aria-hidden="true" />
        {{ uiText(preview ? '返回编辑' : '预览') }}
      </NormalToolbar>
    </template>
  </MdEditor>
</template>
