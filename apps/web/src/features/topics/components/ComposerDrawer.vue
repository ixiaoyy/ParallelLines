<script setup lang="ts">
import { currentLocale, uiText } from "@/shared/i18n/locale";
import {
  BoldOutlined,
  EnterOutlined,
  ItalicOutlined,
  LinkOutlined,
  SmileOutlined,
} from "@ant-design/icons-vue";
import type { ExposeParam, ToolbarNames } from "md-editor-v3";
import DOMPurify from "dompurify";
import { message } from "ant-design-vue";
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { useWritingDraft } from "@/features/drafts/writingDraft";
import type { DraftResponse } from "@/features/drafts/model";
import { useSaveDraft } from "@/features/drafts/queries";
import MarkdownUploadButton from "@/features/uploads/components/MarkdownUploadButton.vue";
import { uploadErrorMessage } from "@/features/uploads/errors";
import { toMarkdownUpload } from "@/features/uploads/model";
import { useUploadFile } from "@/features/uploads/queries";
import { hasAccessToken, resolveApiAssetUrl } from "@/shared/api/client";
import { isApiErrorCode } from "@/shared/api/errors";
import { loadMarkdownEditorWhenIdle } from "@/shared/lib/loadMarkdownEditor";
import UiButton from "@/shared/ui/Button.vue";
import UiCard from "@/shared/ui/Card.vue";

// Loads the heavy markdown editor and its CSS only when the composer is actually rendered.
// Key parameters: none. Return value is the async MdEditor component; side effect is downloading editor assets after idle.
const MdEditor = defineAsyncComponent(loadMarkdownEditorWhenIdle);

interface ReplyDraft {
  body: string;
  version: number;
}

type UploadImageCallback = (images: string[]) => void;
type ComposerMarkupKind = "bold" | "italic" | "quote" | "link";
const REPLY_EMOJIS = ["😊", "😂", "👍", "🙏", "🎉", "❤️", "🤔", "👏", "🔥", "😄", "😅", "💡"];

const props = withDefaults(
  defineProps<{
    mode?: "topic" | "reply";
    boardName?: string;
    topicTitle?: string;
    compact?: boolean;
    submitting?: boolean;
    resetToken?: number;
    draftStorageKey?: string;
    insertText?: string;
    insertToken?: number;
  }>(),
  {
    mode: "topic",
    boardName: "支持与排障",
    topicTitle: "",
    compact: false,
    submitting: false,
    resetToken: 0,
    draftStorageKey: "",
    insertText: "",
    insertToken: 0,
  },
);
const emit = defineEmits<{ submit: [rawMd: string] }>();

const saveDraftMutation = useSaveDraft();
const uploadMutation = useUploadFile();

const draft = ref("");
const title = ref("");
const tags = ref("fastapi, 排障");
const composerEditorRef = ref<ExposeParam | null>(null);
const isDragActive = ref(false);
const uploadStatusMessage = ref("");
const emojiPickerOpen = ref(false);

const currentVersion = ref(1);
const draftNotice = ref("");
const savedLocally = ref(false);
const isSaving = ref(false);
const loadingDraft = ref(true);
let isRestoring = false;
let lastAppliedInsertToken = 0;
let pendingExternalInsert: { markdown: string; token: number } | null = null;

const topicEditorToolbars: ToolbarNames[] = [
  "bold",
  "italic",
  "strikeThrough",
  "quote",
  "unorderedList",
  "orderedList",
  "codeRow",
  "code",
  "link",
  "image",
  "table",
  "revoke",
  "next",
  "preview",
  "fullscreen",
];
const replyEditorToolbars: ToolbarNames[] = [
  "bold",
  "italic",
  "quote",
  "link",
  "image",
  "revoke",
  "next",
];
const editorFooters: [] = [];

const isReplyMode = computed(() => props.mode === "reply");
const heading = computed(() => (isReplyMode.value ? "回复" : "发一条新主题"));
const placeholder = computed(() =>
  isReplyMode.value ? "写下你的回复..." : "输入正文",
);
const editorToolbars = computed(() => (isReplyMode.value ? replyEditorToolbars : topicEditorToolbars));
const canSubmit = computed(() => draft.value.trim().length > 0 && !loadingDraft.value && !props.submitting && !isSaving.value);
const characterCount = computed(() => draft.value.length);

const targetId = computed(() => {
  if (props.mode === "reply" && props.draftStorageKey) {
    const prefix = "parallellines:reply-draft:";
    if (props.draftStorageKey.startsWith(prefix)) {
      return props.draftStorageKey.substring(prefix.length);
    }
  }
  return "";
});

// 父页面按话题编号挂载，存储键的用户后缀不得成为云端 target_id 的一部分。
const owner = useWritingDraft(props.draftStorageKey, "topic", targetId.value);
onBeforeUnmount(() => { if (saveTimeout) clearTimeout(saveTimeout); });

onMounted(async () => {
  await initDraft();
  if (!owner.current()) return;
  loadingDraft.value = false;
  applyExternalInsert(props.insertText, props.insertToken);
});

watch(
  () => props.resetToken,
  () => {
    clearSavedDraft();
  },
);

watch(
  () => props.insertToken,
  () => {
    applyExternalInsert(props.insertText, props.insertToken);
  },
);

watch(draft, () => {
  if (isRestoring) {
    return;
  }
  draftNotice.value = "";
  triggerAutosave();
});

function handleSubmit() {
  const rawMd = draft.value.trim();
  if (!canSubmit.value || !owner.current()) return;

  // 防止延迟的自动保存请求在回复发布后重新创建刚清理的草稿。
  if (saveTimeout) clearTimeout(saveTimeout);
  emit("submit", rawMd);
}

// Submits the current reply when the full-screen mobile sheet top bar asks this child editor to publish.
// Key parameters: none. Return value: none; side effect: emits the submit event through the normal validation path.
function submitFromParent() {
  handleSubmit();
}

defineExpose({
  canSubmit,
  submitFromParent,
});

function insertMarkdownUpload(markdown: string) {
  insertDraftText(markdown);
  if (!isReplyMode.value) {
    composerEditorRef.value?.togglePreview(true);
  }
}

// Inserts Markdown into the current draft without depending on the editor bundle being loaded.
// Key parameter: `markdown` is appended after existing content. Side effect: mutates the local draft ref.
function insertDraftText(markdown: string) {
  const before = draft.value.trimEnd();
  draft.value = before ? `${before}\n\n${markdown}` : markdown;
}

// Applies text requested by the parent, such as quote insertion after opening the mobile composer.
// Key parameters: `markdown` is inserted once per `token`. Side effect: updates the draft and dedupe token.
function applyExternalInsert(markdown: string, token: number) {
  if (!markdown || token === lastAppliedInsertToken) {
    return;
  }

  if (isRestoring) {
    pendingExternalInsert = { markdown, token };
    return;
  }

  lastAppliedInsertToken = token;
  insertDraftText(markdown);
}

// Flushes quote or upload text that arrived while a draft was still being restored.
// Key parameters: none. Return value: none. Side effect: mutates the draft once restoration is complete.
function flushPendingExternalInsert() {
  if (!pendingExternalInsert || isRestoring) {
    return;
  }

  const insert = pendingExternalInsert;
  pendingExternalInsert = null;
  applyExternalInsert(insert.markdown, insert.token);
}

/**
 * Inserts Markdown snippets from the compact mobile reply toolbar.
 *
 * @param kind - Formatting action requested by the tapped toolbar icon.
 * @returns Nothing. Side effect: mutates the draft and focuses the async editor when mounted.
 */
function insertComposerMarkup(kind: ComposerMarkupKind) {
  emojiPickerOpen.value = false;
  const editor = composerEditorRef.value;
  if (!editor) {
    insertDraftText(buildComposerMarkup(kind, ""));
    return;
  }

  editor.insert((selectedText) => ({
    targetValue: buildComposerMarkup(kind, selectedText),
  }));
  editor.focus();
}

/**
 * Builds Markdown used by the reply toolbar while preserving selected text where possible.
 *
 * @param kind - Formatting action to translate into Markdown.
 * @param selectedText - Current md-editor-v3 selection.
 * @returns Markdown string to insert into the draft.
 */
function buildComposerMarkup(kind: ComposerMarkupKind, selectedText: string) {
  const selected = selectedText.trim();
  if (kind === "bold") {
    return `**${selected || "加粗文字"}**`;
  }
  if (kind === "italic") {
    return `*${selected || "斜体文字"}*`;
  }
  if (kind === "quote") {
    return selected
      ? selected.split("\n").map((line) => `> ${line}`).join("\n")
      : "> 引用内容";
  }

  return `[${selected || "链接文字"}](https://)`;
}

// Toggles the compact emoji panel used by reply mode.
// Key parameters: none. Return value: none; side effect: shows or hides emoji buttons near the toolbar.
function toggleEmojiPicker() {
  emojiPickerOpen.value = !emojiPickerOpen.value;
  composerEditorRef.value?.focus();
}

// Inserts a selected emoji into the reply draft at the editor cursor when available.
// Key parameter: `emoji` is the chosen emoji character. Return value: none; side effect: mutates the draft/editor content.
function insertReplyEmoji(emoji: string) {
  emojiPickerOpen.value = false;
  const editor = composerEditorRef.value;
  if (!editor) {
    draft.value = `${draft.value}${emoji}`;
    return;
  }

  editor.insert((selectedText) => ({
    targetValue: `${selectedText}${emoji}`,
  }));
  editor.focus();
}

function handleDragEnter(event: DragEvent) {
  if (eventHasFiles(event)) {
    isDragActive.value = true;
  }
}

function handleDragOver(event: DragEvent) {
  if (!eventHasFiles(event)) {
    return;
  }
  isDragActive.value = true;
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "copy";
  }
}

function handleDragLeave(event: DragEvent) {
  const current = event.currentTarget;
  const related = event.relatedTarget;
  if (current instanceof Node && related instanceof Node && current.contains(related)) {
    return;
  }
  isDragActive.value = false;
}

function handleDrop(event: DragEvent) {
  isDragActive.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  void uploadFiles(files);
}

function eventHasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

async function uploadFiles(files: File[]) {
  const uploadableFiles = files.filter((file) => file.size > 0);
  if (!uploadableFiles.length) {
    uploadStatusMessage.value = "没有发现可上传的文件。";
    return;
  }

  uploadStatusMessage.value = uiText("正在上传 {value0} 个文件…", { value0: uploadableFiles.length });
  let uploadedCount = 0;

  try {
    for (const file of uploadableFiles) {
      if (!owner.current()) return;
      const upload = await uploadMutation.mutateAsync({ file, kind: "post_attachment" });
      if (!owner.current()) return;
      insertMarkdownUpload(toMarkdownUpload(upload, resolveApiAssetUrl(upload.url) ?? upload.url));
      uploadedCount += 1;
    }
    uploadStatusMessage.value = uiText("{value0} 个文件已上传", { value0: uploadedCount });
  } catch (error) {
    uploadStatusMessage.value = uploadErrorMessage(error);
  }
}

/**
 * Uploads images selected from md-editor-v3 and returns absolute image URLs to its callback.
 * `files` comes from the editor image toolbar; `callback` inserts the uploaded images into the current Markdown draft.
 * Side effect: updates the upload status and reuses the authenticated post-attachment upload mutation.
 */
async function handleEditorImageUpload(files: File[], callback: UploadImageCallback) {
  const uploadableFiles = files.filter((file) => file.size > 0);
  if (!uploadableFiles.length) {
    return;
  }

  uploadStatusMessage.value = uiText("正在上传 {value0} 个文件…", { value0: uploadableFiles.length });

  try {
    const images: string[] = [];
    for (const file of uploadableFiles) {
      if (!owner.current()) return;
      const upload = await uploadMutation.mutateAsync({ file, kind: "post_attachment" });
      if (!owner.current()) return;
      images.push(resolveApiAssetUrl(upload.url) ?? upload.url);
    }
    callback(images);
    if (!isReplyMode.value) {
      composerEditorRef.value?.togglePreview(true);
    }
    uploadStatusMessage.value = "";
  } catch (error) {
    uploadStatusMessage.value = uploadErrorMessage(error);
  }
}

/**
 * Sanitizes md-editor-v3 preview HTML before it is rendered inside the editor preview pane.
 * `html` is generated from the current Markdown draft; the returned string strips unsafe markup while keeping safe link attrs.
 * Side effect: none.
 */
function sanitizeEditorHtml(html: string) {
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel"],
  });
}

async function initDraft() {
  isRestoring = true;
  const localDraft = readSavedDraft();
  let serverDraft: DraftResponse | null = null;

  if (hasAccessToken() && targetId.value) {
    try {
      serverDraft = await owner.lookup();
    } catch {
      draftNotice.value = "无法读取云端草稿，请先核对当前内容";
    }
  }

  if (!owner.current()) return;
  if (localDraft && serverDraft) {
    const localVer = localDraft.version ?? 1;
    const serverVer = serverDraft.version;

    if (localVer > serverVer) {
      loadDraftState(localVerDraft(localDraft));
      void performServerSave();
    } else if (serverVer > localVer) {
      loadDraftState(serverDraftToLocal(serverDraft));
      saveLocalDraft();
    } else {
      const mappedServer = serverDraftToLocal(serverDraft);
      if (isDraftEqual(localDraft, mappedServer)) {
        loadDraftState(localDraft);
      } else {
        loadDraftState(localDraft);
        void performServerSave();
      }
    }
  } else if (localDraft) {
    loadDraftState(localVerDraft(localDraft));
    if (!draftNotice.value && targetId.value) {
      void performServerSave();
    }
  } else if (serverDraft) {
    loadDraftState(serverDraftToLocal(serverDraft));
    saveLocalDraft();
  } else {
    loadDraftState({ body: "", version: 1 });
  }

  nextTick(() => {
    isRestoring = false;
    flushPendingExternalInsert();
  });
}

function localVerDraft(local: ReplyDraft): ReplyDraft {
  return {
    body: local.body,
    version: local.version ?? 1,
  };
}

function serverDraftToLocal(server: DraftResponse): ReplyDraft {
  return {
    body: (server.data.body as string) ?? "",
    version: server.version,
  };
}

function isDraftEqual(a: ReplyDraft, b: ReplyDraft) {
  return a.body === b.body;
}

function loadDraftState(state: ReplyDraft) {
  isRestoring = true;
  draft.value = state.body;
  currentVersion.value = state.version ?? 1;

  nextTick(() => {
    isRestoring = false;
    flushPendingExternalInsert();
  });
}

function saveLocalDraft() {
  if (!props.draftStorageKey || typeof window === "undefined") {
    return;
  }

  try {
    const state: ReplyDraft = {
      body: draft.value,
      version: currentVersion.value,
    };
    savedLocally.value = owner.write(state);
  } catch {
    savedLocally.value = false;
    draftNotice.value = "草稿未保存，请复制内容后重试";
  }
}

function readSavedDraft(): ReplyDraft | null {
  if (!props.draftStorageKey || typeof window === "undefined") {
    return null;
  }

  try {
    const raw = owner.read();
    if (!raw) {
      return null;
    }

    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        return {
          body: parsed.body ?? "",
          version: parsed.version ?? 1,
        };
      }
    }

    return {
      body: raw,
      version: 1,
    };
  } catch {
    draftNotice.value = "无法读取此设备上的草稿";
    return null;
  }
}

/** 回复成功后云端已删除该话题草稿；不重复删除另一标签页可能刚写入的内容。 */
function clearSavedDraft() {
  if (!owner.current()) return;
  isRestoring = true;
  draft.value = "";
  currentVersion.value = 1;
  try {
    owner.clearPublished();
  } catch {
    message.warning(uiText("已发布，但草稿可能仍保留"));
  }
  nextTick(() => {
    isRestoring = false;
    flushPendingExternalInsert();
  });
}

let saveTimeout: ReturnType<typeof setTimeout> | null = null;

function triggerAutosave() {
  if (!owner.current() || props.submitting) return;
  saveLocalDraft();

  if (!hasAccessToken() || !targetId.value) {
    return;
  }

  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  saveTimeout = setTimeout(async () => {
    await performServerSave();
  }, 1000);
}

async function performServerSave() {
  if (isSaving.value || !owner.current() || props.submitting) return;
  if (!navigator.onLine) {
    if (savedLocally.value) draftNotice.value = "草稿仅保存在此设备，请重试同步";
    return;
  }
  isSaving.value = true;
  const nextVersion = currentVersion.value + 1;
  const draftPayload = { body: draft.value };

  try {
    const result = await saveDraftMutation.mutateAsync({
      target_type: "topic",
      target_id: targetId.value,
      draft_type: "reply",
      data: draftPayload,
      version: nextVersion,
    });

    if (!owner.current()) return;
    currentVersion.value = result.version;
    saveLocalDraft();
    if (draftPayload.body === draft.value) {
      draftNotice.value = savedLocally.value ? "" : "草稿已同步，但此设备无法保存副本";
    }
  } catch (error: unknown) {
    if (!owner.current()) return;
    if (isApiErrorCode(error, "draft_conflict")) {
      await handleDraftConflict(draftPayload.body);
    } else {
      draftNotice.value = savedLocally.value
        ? "草稿仅保存在此设备，请重试同步"
        : "草稿未保存，请复制内容后重试";
    }
  } finally {
    isSaving.value = false;
    // 上一次保存结束后，仅在回复内容又有改动时继续同步，避免轮询等待。
    if (draftPayload.body !== draft.value && !draftNotice.value) triggerAutosave();
  }
}

// before 是提交同步时的回复；等待云端期间已继续编辑时不能用旧回执覆盖。
async function handleDraftConflict(before: string) {
  if (saveTimeout) clearTimeout(saveTimeout);
  try {
    const serverDraft = await owner.lookup();
    if (!owner.current()) return;
    if (serverDraft && before === draft.value) {
      loadDraftState(serverDraftToLocal(serverDraft));
      draftNotice.value = "草稿已在其他设备更新，已加载最新版本。";
      saveLocalDraft();
      return;
    }
  } catch {
    // 加载异常与无可用草稿均保持当前输入并显示下方冲突提示。
  }
  draftNotice.value = "草稿有冲突，未能加载新版本，当前内容已保留";
}

async function handleSaveDraft() {
  saveLocalDraft();
  if (hasAccessToken() && targetId.value) {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    await performServerSave();
  }
}
</script>

<template>
  <p v-if="loadingDraft" role="status">{{ uiText("正在读取草稿…") }}</p>
  <UiCard v-else class="composer" :class="{ 'composer--compact': compact, 'composer--reply': isReplyMode }">
    <div v-if="!isReplyMode" class="composer-heading">
      <strong>{{ uiText(heading) }}</strong>
    </div>

    <label v-if="!isReplyMode" class="composer-field">
      <span>{{ uiText("标题") }}</span>
      <input v-model="title" :placeholder="uiText('输入标题')" />
    </label>

    <section
      class="composer-editor"
      :class="{ 'composer-editor--dragging': isDragActive }"
      :aria-label="uiText('Markdown 编辑器')"
      @dragenter.prevent="handleDragEnter"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
      @drop.prevent="handleDrop"
    >
      <MdEditor
        ref="composerEditorRef"
        v-model="draft"
        class="composer-md-editor"
        :id="isReplyMode ? 'reply-composer-editor' : 'topic-composer-editor'"
        :language="currentLocale"
        theme="light"
        preview-theme="github"
        code-theme="atom"
        :preview="false"
        :footers="editorFooters"
        :toolbars="editorToolbars"
        :sanitize="sanitizeEditorHtml"
        :transform-img-url="resolveApiAssetUrl"
        :disabled="submitting"
        :no-katex="true"
        :no-mermaid="true"
        :no-img-zoom-in="true"
        :show-code-row-number="false"
        :placeholder="uiText(placeholder)"
        @onUploadImg="handleEditorImageUpload"
      />

      <span v-if="isReplyMode" class="composer-editor-count">{{ characterCount }} / 20000</span>

      <div v-if="isReplyMode && emojiPickerOpen" id="reply-emoji-panel" class="composer-emoji-panel" :aria-label="uiText('选择表情')">
        <button
          v-for="emoji in REPLY_EMOJIS"
          :key="emoji"
          type="button"
          class="composer-emoji-panel__item"
          :aria-label="uiText('插入表情 {value0}', { value0: emoji })"
          @click="insertReplyEmoji(emoji)"
        >
          {{ emoji }}
        </button>
      </div>

      <div v-if="isReplyMode" class="composer-mobile-tools" :aria-label="uiText('回复工具')">
        <button type="button" :aria-label="uiText('加粗')" @click="insertComposerMarkup('bold')">
          <BoldOutlined aria-hidden="true" />
        </button>
        <button type="button" :aria-label="uiText('斜体')" @click="insertComposerMarkup('italic')">
          <ItalicOutlined aria-hidden="true" />
        </button>
        <button type="button" :aria-label="uiText('链接')" @click="insertComposerMarkup('link')">
          <LinkOutlined aria-hidden="true" />
        </button>
        <span class="composer-mobile-tools__divider" aria-hidden="true"></span>
        <button type="button" class="composer-mobile-tools__text" :aria-label="uiText('引用')" @click="insertComposerMarkup('quote')">
          <EnterOutlined aria-hidden="true" />
          <span>{{ uiText("引用") }}</span>
        </button>
        <button
          type="button"
          class="composer-mobile-tools__emoji-trigger"
          :class="{ 'is-active': emojiPickerOpen }"
          :aria-label="uiText('表情')"
          aria-controls="reply-emoji-panel"
          :aria-expanded="emojiPickerOpen"
          @click="toggleEmojiPicker"
        >
          <SmileOutlined aria-hidden="true" />
        </button>
      </div>

      <div v-if="isDragActive" class="composer-drop-hint" aria-hidden="true">
        {{ uiText("松开上传") }}
      </div>
    </section>

    <div class="composer-upload-row">
      <MarkdownUploadButton
        :compact="compact"
        :label="uiText('上传附件')"
        :disabled="uploadMutation.isPending.value"
        @insert="insertMarkdownUpload"
      />
      <span v-if="uploadStatusMessage" class="composer-upload-status" role="status">{{ uiText(uploadStatusMessage) }}</span>
      <span v-if="isSaving" class="composer-upload-status" role="status">{{ uiText("保存中…") }}</span>
    </div>
    <div v-if="draftNotice" class="conflict-banner" role="alert">
      {{ uiText(draftNotice) }}
      <UiButton
        v-if="isReplyMode && !isSaving"
        tone="ghost"
        type="button"
        :disabled="submitting"
        @click="handleSaveDraft"
      >
        {{ uiText("保存草稿") }}
      </UiButton>
    </div>

    <label v-if="!isReplyMode" class="composer-field composer-field--tags">
      <span>{{ uiText("标签") }}</span>
      <input v-model="tags" :placeholder="uiText('输入标签')" />
    </label>

    <footer v-if="!isReplyMode">
      <UiButton tone="ghost" @click="handleSaveDraft">{{ uiText("保存草稿") }}</UiButton>
      <UiButton tone="primary" :disabled="!canSubmit" @click="handleSubmit">
        {{ submitting ? uiText("发布中…") : isReplyMode ? uiText("发布回复") : uiText("创建主题") }}
      </UiButton>
    </footer>
  </UiCard>
</template>

<style scoped lang="scss" src="./ComposerDrawer.scss"></style>
