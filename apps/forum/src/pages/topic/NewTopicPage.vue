<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { message } from "ant-design-vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { BoardSummary } from "@/entities/board/model";
import SimilarTopicHints from "@/features/ai/components/SimilarTopicHints.vue";
import WritingReview from "@/features/ai/components/WritingReview.vue";
import { useCurrentUser } from "@/features/auth/queries";
import { useBoards } from "@/features/boards/queries";
import { useWritingDraft } from "@/features/drafts/writingDraft";
import type { DraftResponse } from "@/features/drafts/model";
import { useSaveDraft } from "@/features/drafts/queries";
import ArticleEditor from "@/features/posts/components/ArticleEditor.vue";
import { useCreateTopic } from "@/features/topics/queries";
import MarkdownUploadButton from "@/features/uploads/components/MarkdownUploadButton.vue";
import { uploadErrorMessage } from "@/features/uploads/errors";
import { useUploadFile } from "@/features/uploads/queries";
import { contentPolicyMessage, isApiErrorCode } from "@/shared/api/errors";
import { ApiError, resolveApiAssetUrl } from "@/shared/api/client";
import { readRouteParam } from "@/shared/router/params";
import { topicDetailRoute } from "@/shared/router/topicRoutes";
import UiButton from "@/shared/ui/Button.vue";

interface NewTopicDraft {
  boardSlug: string;
  title: string;
  body: string;
  tags: string;
  version: number;
}

type UploadImageCallback = (images: string[]) => void;

const DRAFT_STORAGE_KEY = "parallellines:new-topic-draft";

const route = useRoute();
const router = useRouter();
const boardsQuery = useBoards();
const currentUser = useCurrentUser();
const createTopic = useCreateTopic();
const saveDraftMutation = useSaveDraft();
const owner = useWritingDraft(DRAFT_STORAGE_KEY, "new_topic", "");
const loadingDraft = ref(true);
const uploadMutation = useUploadFile();

const selectedBoardSlug = ref("");
const title = ref("");
const body = ref("");
const tags = ref("");
const currentVersion = ref(1);
const topicEditorRef = ref<InstanceType<typeof ArticleEditor> | null>(null);

const publishError = ref("");
const uploadStatusMessage = ref("");
const draftNotice = ref("");
const saveStatus = ref("");
let editRevision = 0;
const isSaving = ref(false);

const boardOptions = computed(() => boardsQuery.data.value ?? []);
const publishableBoardOptions = computed(() => boardOptions.value.filter((board) => board.canCreateTopic));
const selectedBoard = computed(
  () => boardOptions.value.find((board) => board.slug === selectedBoardSlug.value),
);
const selectedBoardCanCreateTopic = computed(() => Boolean(selectedBoard.value?.canCreateTopic));

const parsedTags = computed(() =>
  tags.value
    .split(/[，,]/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8),
);
const missingRequiredTags = computed(() => {
  const required = selectedBoard.value?.requiredTags ?? [];
  return required.filter((tag) => !parsedTags.value.includes(tag));
});
const disallowedTags = computed(() => {
  const allowed = selectedBoard.value?.allowedTags ?? [];
  if (!allowed.length) {
    return [];
  }

  return parsedTags.value.filter((tag) => !allowed.includes(tag));
});
const suggestedTags = computed(() => {
  const board = selectedBoard.value;
  if (!board) {
    return [];
  }

  return [...new Set([...board.requiredTags, ...board.allowedTags])]
    .filter((tag) => !parsedTags.value.includes(tag))
    .slice(0, 8);
});
const tagIssue = computed(() => {
  if (missingRequiredTags.value.length) {
    return uiText("需要：{value0}", { value0: missingRequiredTags.value.map((tag) => `#${tag}`).join(" ") });
  }

  if (disallowedTags.value.length) {
    return uiText("不可用：{value0}", { value0: disallowedTags.value.map((tag) => `#${tag}`).join(" ") });
  }

  return "";
});
const isBodyTooLong = computed(() => body.value.length > 20000);
let isRestoring = false;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
// 输入已同步保留在当前用户的本机键；离开页面后不再触发延时写入。
onBeforeUnmount(() => { if (saveTimeout) clearTimeout(saveTimeout); });

watch(
  selectedBoard,
  (board) => {
    if (!board || isRestoring) {
      return;
    }

    ensureRequiredTags(board);
    if (!body.value.trim() && board.postTemplate) {
      body.value = board.postTemplate;
    }
  },
  { immediate: true },
);

watch(
  boardOptions,
  (options) => {
    const queryBoard = readRouteParam(route.query.board as string | string[] | undefined);
    if (options.some((board) => board.slug === queryBoard && board.canCreateTopic)) {
      selectedBoardSlug.value = queryBoard;
      return;
    }

    if (selectedBoardSlug.value && !publishableBoardOptions.value.some((board) => board.slug === selectedBoardSlug.value)) {
      selectedBoardSlug.value = "";
    }
  },
  { immediate: true },
);

watch([selectedBoardSlug, title, body, tags], () => {
  if (isRestoring || loadingDraft.value || !owner.current()) {
    return;
  }

  publishError.value = "";
  draftNotice.value = "";
  editRevision++;
  triggerAutosave();
});

onMounted(async () => {
  isRestoring = true;
  const localDraft = readSavedDraft();
  let serverDraft: DraftResponse | null = null;

  try {
    serverDraft = await owner.lookup();
  } catch {
    draftNotice.value = "无法读取云端草稿，请先核对当前内容";
  }

  if (!owner.current()) return;
  if (localDraft && serverDraft) {
    const localVersion = localDraft.version ?? 1;
    if (localVersion >= serverDraft.version) {
      loadDraftState(localVerDraft(localDraft));
      if (localVersion > serverDraft.version) {
        void performServerSave();
      }
    } else {
      loadDraftState(serverDraftToLocal(serverDraft));
      saveLocalDraft();
    }
  } else if (localDraft) {
    loadDraftState(localVerDraft(localDraft));
    if (!draftNotice.value) {
      void performServerSave();
    }
  } else if (serverDraft) {
    loadDraftState(serverDraftToLocal(serverDraft));
    saveLocalDraft();
  }

  nextTick(() => {
    isRestoring = false;
    loadingDraft.value = false;
    if (selectedBoard.value) {
      ensureRequiredTags(selectedBoard.value);
    }
  });
});

function addTag(tag: string) {
  const currentTags = parsedTags.value;
  if (currentTags.includes(tag)) {
    return;
  }

  tags.value = [...currentTags, tag].join(", ");
}

function removeTag(tag: string) {
  tags.value = parsedTags.value.filter((current) => current !== tag).join(", ");
}

function ensureRequiredTags(board: BoardSummary) {
  if (!board.requiredTags.length) {
    return;
  }

  const nextTags = [...new Set([...parsedTags.value, ...board.requiredTags])];
  if (nextTags.length !== parsedTags.value.length) {
    tags.value = nextTags.join(", ");
  }
}

function insertMarkdownUpload(markdown: string) {
  const before = body.value.trimEnd();
  body.value = before ? `${before}\n\n${markdown}` : markdown;
  topicEditorRef.value?.togglePreview(true);
}

/**
 * Uploads images selected from md-editor-v3 and returns absolute image URLs to its callback.
 * `files` comes from the editor image toolbar; `callback` inserts the uploaded images into the Markdown body.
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
    topicEditorRef.value?.togglePreview(true);
    uploadStatusMessage.value = "";
  } catch (error) {
    uploadStatusMessage.value = uploadErrorMessage(error);
  }
}

async function handleSubmit() {
  if (!owner.current() || loadingDraft.value || createTopic.isPending.value || isSaving.value) return;
  if (!navigator.onLine) {
    publishError.value = "当前离线，内容已保留。联网后请手动发送。";
    return;
  }
  const validation = validationMessage();
  if (validation) {
    publishError.value = validation;
    return;
  }

  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  publishError.value = "";

  try {
    const topic = await createTopic.mutateAsync({
      boardSlug: selectedBoardSlug.value,
      payload: {
        title: title.value.trim(),
        raw_md: body.value.trim(),
        tags: parsedTags.value,
        poll: null,
      },
    });

    if (!owner.current()) return;
    clearPublishedDraft();
    await router.push(topicDetailRoute(topic));
  } catch (error) {
    publishError.value =
      boardPolicyMessage(error) ?? contentPolicyMessage(error, "未登录或服务暂时不可用，内容已保留。");
  }
}

// 话题已发布后，草稿清理失败不能把发布误报成失败并诱导重复提交。
function clearPublishedDraft() {
  try {
    owner.clearPublished();
  } catch {
    message.warning(uiText("已发布，但草稿可能仍保留"));
  }
}

async function handleSaveDraft() {
  if (!owner.current() || loadingDraft.value || createTopic.isPending.value) return;
  if (saveTimeout) clearTimeout(saveTimeout);
  await performServerSave();
}

function validationMessage(): string {
  if (boardsQuery.isError.value) {
    return "版块列表不可用，请稍后再试。";
  }

  if (!selectedBoard.value) {
    return "请选择版块。";
  }

  if (!selectedBoardCanCreateTopic.value) {
    return "该版块暂不允许你发布主题。";
  }

  if (title.value.trim().length < 4) {
    return "标题至少 4 个字。";
  }

  if (!body.value.trim()) {
    return "正文不能为空。";
  }

  if (isBodyTooLong.value) {
    return "正文不能超过 20000 字。";
  }

  if (missingRequiredTags.value.length) {
    return uiText("请补齐标签：{value0}", { value0: missingRequiredTags.value.map((tag) => `#${tag}`).join(" ") });
  }

  if (disallowedTags.value.length) {
    return uiText("这些标签不可用：{value0}", { value0: disallowedTags.value.map((tag) => `#${tag}`).join(" ") });
  }

  return "";
}

function triggerAutosave() {
  if (!owner.current() || createTopic.isPending.value) return;
  saveLocalDraft();

  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  saveTimeout = setTimeout(async () => {
    await performServerSave();
  }, 1000);
}

async function performServerSave() {
  if (isSaving.value || !owner.current() || createTopic.isPending.value) return;
  if (!navigator.onLine) {
    if (saveLocalDraft()) saveStatus.value = "草稿仅保存在此设备，请重试同步";
    return;
  }
  isSaving.value = true;
  const savingRevision = editRevision;
  const nextVersion = currentVersion.value + 1;

  try {
    const result = await saveDraftMutation.mutateAsync({
      target_type: "new_topic",
      target_id: "",
      draft_type: "topic",
      data: {
        boardSlug: selectedBoardSlug.value,
        title: title.value,
        body: body.value,
        tags: tags.value,
      },
      version: nextVersion,
    });

    if (!owner.current()) return;
    currentVersion.value = result.version;
    // 同步过程中可能继续输入；旧版本的回执不能标记新内容已同步。
    const saved = saveLocalDraft();
    if (savingRevision === editRevision) {
      draftNotice.value = "";
      saveStatus.value = saved ? "草稿已同步" : "草稿已同步，但此设备无法保存副本";
    }
  } catch (error: unknown) {
    if (!owner.current()) return;
    if (isApiErrorCode(error, "draft_conflict")) {
      await handleDraftConflict(savingRevision);
    } else if (saveLocalDraft()) {
      saveStatus.value = "草稿仅保存在此设备，请重试同步";
    }
  } finally {
    isSaving.value = false;
    if (savingRevision !== editRevision && !draftNotice.value) triggerAutosave();
  }
}

// 冲突时只覆盖发起保存时的同一版输入；加载失败或继续编辑时保留当前文本。
async function handleDraftConflict(savingRevision: number) {
  if (saveTimeout) clearTimeout(saveTimeout);
  try {
    const serverDraft = await owner.lookup();
    if (!owner.current()) return;
    if (serverDraft && savingRevision === editRevision) {
      loadDraftState(serverDraftToLocal(serverDraft));
      saveLocalDraft();
      draftNotice.value = "草稿已在其他设备更新，已加载最新版本。";
      return;
    }
  } catch {
    // 加载异常与无可用草稿均保持当前输入，等用户再次保存。
  }
  draftNotice.value = "草稿有冲突，未能加载新版本，当前内容已保留";
}

function boardPolicyMessage(error: unknown): string | null {
  if (error instanceof ApiError && error.code === "required_tags_missing") {
    const missing = Array.isArray(error.details.missing_tags)
      ? error.details.missing_tags.join("、")
      : "必填标签";
    return uiText("请补齐标签：{value0}", { value0: missing });
  }

  if (error instanceof ApiError && error.code === "tag_not_allowed") {
    const disallowed = Array.isArray(error.details.disallowed_tags)
      ? error.details.disallowed_tags.join("、")
      : "不允许的标签";
    return uiText("这些标签不可用：{value0}", { value0: disallowed });
  }

  if (error instanceof ApiError && error.code === "board_topic_create_restricted") {
    return "该版块暂不允许你发布主题。";
  }

  return null;
}

function localVerDraft(local: NewTopicDraft): NewTopicDraft {
  return {
    boardSlug: local.boardSlug,
    title: local.title,
    body: local.body,
    tags: local.tags,
    version: local.version ?? 1,
  };
}

function serverDraftToLocal(server: DraftResponse): NewTopicDraft {
  return {
    boardSlug: (server.data.boardSlug as string) ?? "",
    title: (server.data.title as string) ?? "",
    body: (server.data.body as string) ?? "",
    tags: (server.data.tags as string) ?? "",
    version: server.version,
  };
}

function loadDraftState(draft: NewTopicDraft) {
  isRestoring = true;
  selectedBoardSlug.value = draft.boardSlug;
  title.value = draft.title;
  body.value = draft.body;
  tags.value = draft.tags;
  currentVersion.value = draft.version ?? 1;

  nextTick(() => {
    isRestoring = false;
  });
}

// 保存本机副本并返回实际写入结果；浏览器禁止存储时不阻断云端同步。
function saveLocalDraft(): boolean {
  if (typeof window === "undefined") return false;

  const draft: NewTopicDraft = {
    boardSlug: selectedBoardSlug.value,
    title: title.value,
    body: body.value,
    tags: tags.value,
    version: currentVersion.value,
  };

  try {
    if (!owner.write(draft)) return false;
    saveStatus.value = "草稿已保存在此设备";
    return true;
  } catch {
    saveStatus.value = "草稿未保存，请复制内容后重试";
    return false;
  }
}

function readSavedDraft() {
  if (typeof window === "undefined") return null;
  try {
    const rawDraft = owner.read();
    if (!rawDraft) return null;
    const value: unknown = JSON.parse(rawDraft);
    if (isDraft(value)) return value;
  } catch {
    // 读取受限或副本损坏时，仍允许恢复云端草稿。
  }
  draftNotice.value = "无法读取此设备上的草稿";
  return null;
}

function isDraft(value: unknown): value is NewTopicDraft {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.boardSlug === "string" &&
    typeof value.title === "string" &&
    typeof value.body === "string" &&
    typeof value.tags === "string" &&
    (value.version === undefined || typeof value.version === "number")
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
</script>

<template>
  <div class="new-topic-page">
    <p v-if="loadingDraft" role="status">{{ uiText("正在读取草稿…") }}</p>
    <form v-else class="topic-composer" :aria-label="uiText('创建新话题')" @submit.prevent="handleSubmit">
      <div class="composer-card" :inert="createTopic.isPending.value">
        <header class="composer-heading">
          <h1>{{ uiText("创建新话题") }}</h1>
          <span class="draft-status" role="status">{{ isSaving ? uiText("保存中…") : uiText(saveStatus) }}</span>
        </header>

        <div v-if="draftNotice" class="conflict-banner" role="alert">{{ uiText(draftNotice) }}</div>

        <label class="title-field">
          <span class="sr-only">{{ uiText("标题") }}</span>
          <input
            v-model="title"
            maxlength="180"
            :placeholder="uiText('标题')"
            autocomplete="off"
          />
        </label>

        <div class="composer-meta-row">
          <label class="select-field">
            <span class="sr-only">{{ uiText("版块") }}</span>
            <select v-model="selectedBoardSlug" :disabled="boardsQuery.isLoading.value || !publishableBoardOptions.length">
              <option value="" disabled>{{ uiText("选择版块") }}</option>
              <option v-if="boardsQuery.isLoading.value" value="">{{ uiText("正在加载版块…") }}</option>
              <option v-else-if="!publishableBoardOptions.length" value="">{{ uiText("暂无可发布版块") }}</option>
              <option
                v-for="board in publishableBoardOptions"
                :key="board.id"
                :value="board.slug"
              >
                {{ board.parentBoardName ? `${board.parentBoardName} / ` : "" }}{{ board.name }}
              </option>
            </select>
          </label>

          <label class="tag-field">
            <span class="sr-only">{{ uiText("标签") }}</span>
            <input
              v-model="tags"
              :placeholder="selectedBoard?.requiredTags.length ? uiText('标签，必填') : uiText('标签，可选')"
              :aria-required="Boolean(selectedBoard?.requiredTags.length)"
            />
          </label>
        </div>

        <div v-if="suggestedTags.length || parsedTags.length || tagIssue" class="tag-strip" :aria-label="uiText('标签')">
          <button
            v-for="tag in suggestedTags"
            :key="tag"
            type="button"
            class="tag-suggestion"
            @click="addTag(tag)"
          >
            + #{{ tag }}
          </button>
          <button
            v-for="tag in parsedTags"
            :key="`selected-${tag}`"
            type="button"
            class="tag-chip"
            @click="removeTag(tag)"
          >
            #{{ tag }} ×
          </button>
          <span v-if="tagIssue" class="tag-issue">{{ tagIssue }}</span>
        </div>

        <SimilarTopicHints
          v-if="currentUser.data.value && selectedBoardCanCreateTopic && selectedBoard?.visibility==='public'
            && selectedBoard.slug!=='private-space' && !createTopic.isPending.value"
          :key="currentUser.data.value.id+':'+selectedBoard.id"
          :owner="currentUser.data.value.id" :current="owner.current"
          :title="title" :body="body" :tags="parsedTags"
        />

        <div class="editor-box">
          <ArticleEditor
            id="new-topic-editor"
            ref="topicEditorRef"
            v-model="body"
            class="topic-md-editor"
            article
            :disabled="createTopic.isPending.value"
            :upload="handleEditorImageUpload"
          />
        </div>

        <div class="composer-upload-row">
          <MarkdownUploadButton compact :label="uiText('上传附件')" @insert="insertMarkdownUpload" />
          <span v-if="uploadStatusMessage" class="editor-upload-status" role="status">{{ uiText(uploadStatusMessage) }}</span>
          <span class="body-count" :class="{ 'is-over-limit': isBodyTooLong }">{{ body.length }} / 20000</span>
        </div>

        <WritingReview
          v-if="!loadingDraft && currentUser.data.value && selectedBoardCanCreateTopic
            && selectedBoard?.visibility==='public' && selectedBoard.slug!=='private-space' && !createTopic.isPending.value"
          :key="currentUser.data.value.id+':writing:'+selectedBoard.id"
          :owner="currentUser.data.value.id" :current="owner.current" :board="selectedBoard.slug"
          :title="title" :body="body" @spacing="topicEditorRef?.applySpacing(body, $event)"
        />
        <p v-if="publishError" class="form-error" role="alert">{{ uiText(publishError) }}</p>

        <footer class="composer-footer">
          <RouterLink class="board-link" to="/boards">{{ uiText("返回版块目录") }}</RouterLink>
          <UiButton type="button" tone="ghost" :disabled="isSaving || createTopic.isPending.value" @click="handleSaveDraft">{{ uiText("保存草稿") }}</UiButton>
          <UiButton type="submit" tone="primary" :disabled="isSaving || createTopic.isPending.value || boardsQuery.isLoading.value || !publishableBoardOptions.length || isBodyTooLong">
            {{ createTopic.isPending.value ? uiText("发布中…") : uiText("发布") }}
          </UiButton>
        </footer>
      </div>
    </form>
  </div>
</template>

<style scoped lang="scss" src="./NewTopicPage.scss"></style>
