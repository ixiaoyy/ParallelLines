<script setup lang="ts">
import { CloseOutlined, EditOutlined, EnvironmentOutlined, PictureOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

import type { UserPublic } from "@/features/auth/model";
import { useCurrentUser } from "@/features/auth/queries";
import { todayDateString, type SpaceJournalItem, type SpaceJournalUpdatePayload } from "@/features/space/model";
import { buildDraft, useMomentDrafts } from "@/features/space/momentDrafts";
import { useCreateSpaceJournal, useUpdateSpaceJournal } from "@/features/space/queries";
import { uploadFile } from "@/features/uploads/api";
import { ApiError, hasAccessToken } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiButton from "@/shared/ui/Button.vue";
import MomentPhotos from "./MomentPhotos.vue";
import SpacePhoto from "./SpacePhoto.vue";

const props = defineProps<{
  user?: UserPublic | null;
  busy?: boolean;
  editing?: SpaceJournalItem;
  reviewPosts?: () => Promise<boolean>;
}>();
const emit = defineEmits<{ published: []; saved: []; cancel: [] }>();
const route = useRoute();
const createMoment = useCreateSpaceJournal();
const updateMoment = useUpdateSpaceJournal();
// 编辑器按需挂载，沿用登录用户缓存；动态列表中的其他行不需要各自订阅账号。
const currentUser = props.editing ? useCurrentUser() : null;
const actor = computed(() => props.editing ? currentUser?.data.value : props.user);
const bodyInput = ref<HTMLTextAreaElement | null>(null);
const imageInput = ref<HTMLInputElement | null>(null);
const supportedImages = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const photoLimit = 9;

// 新建草稿随圈子外壳存续，编辑快照仅在当前卡片内使用；不能把原文复制进新动态。
const session = useMomentDrafts();
const initial = buildDraft(props.editing);
const draft = props.editing ? ref(buildDraft(props.editing)) : computed({
  get: () => session.value.post,
  set: value => { session.value.post = value; },
});
let mounted = true;
const hasDraft = computed(() => !props.editing && Boolean(draft.value.content || draft.value.location ||
  draft.value.tags || draft.value.photos.length));
const reviewed = ref(false);
const reviewing = ref(false);
const sending = computed(() => draft.value.sending || createMoment.isPending.value || updateMoment.isPending.value);
const tags = computed(() => {
  const current = draft.value;
  const explicit = current.tags.split(/[\s#,，]+/u).filter(Boolean);
  // 旧标签可能含空格，保留其原始边界；仅新建动态从正文提取话题。
  if (props.editing) {
    return explicit.length ? [...new Set([...current.existingTags, ...explicit])] : current.existingTags;
  }
  const inline = Array.from(current.content.matchAll(/#([\p{L}\p{N}_-]+)/gu), match => match[1]!);
  return [...new Set([...explicit, ...inline])];
});
const editPatch = computed<SpaceJournalUpdatePayload>(() => {
  const current = draft.value;
  const patch: SpaceJournalUpdatePayload = {};
  if (!props.editing) return patch;
  // 只发送有改动的字段，不改原日期、清单、账单快照、信纸、旧枚举或未修改的附件。
  if (current.title !== initial.title) patch.title = current.title;
  if (current.content !== initial.content) patch.content = current.content.trim() ? current.content : "图片记录";
  if (current.location !== initial.location) patch.location = current.location;
  if (current.visibility && current.visibility !== initial.visibility) patch.visibility = current.visibility;
  if (JSON.stringify(current.photos) !== JSON.stringify(initial.photos)) patch.media_urls = [...current.photos];
  if (JSON.stringify(tags.value) !== JSON.stringify(initial.existingTags)) patch.tags = tags.value;
  return patch;
});
// 保存时同时验证当前身份和卡片归属，不能仅依赖编辑按钮是否可见。
const canPublish = computed(() => {
  if (!actor.value || props.busy || draft.value.needsReview || !draft.value.visibility || draft.value.uploading || sending.value) return false;
  if (!draft.value.content.trim() && !draft.value.photos.length) return false;
  return !props.editing || (props.editing.user_id === actor.value.id
    && !props.editing.is_locked && Object.keys(editPatch.value).length > 0);
});
const submitLabel = computed(() => props.editing
  ? uiText(sending.value ? "保存中…" : "保存修改")
  : uiText(sending.value ? "发布中…" : "发布动态"),
);

// 更换会话时旧核对结果和编辑状态都不应保留。
watch(session, () => {
  reviewed.value = false;
  if (props.editing) emit("cancel");
});
// 一旦离开本次核对所用的列表，再次确认前需要看到最新结果。
watch(() => route.fullPath, () => { reviewed.value = false; });
onMounted(() => {
  if (props.editing) bodyInput.value?.focus();
});
onBeforeUnmount(() => {
  mounted = false;
  if (props.editing) draft.value = buildDraft();
});

/** 收起时只渲染一行预览，恢复输入后再移交光标，避免手机裁掉第二行文字。 */
async function resumeDraft() {
  draft.value.expanded = true;
  await nextTick();
  bodyInput.value?.focus();
}

/** 结果未确认时保留原样，不能根据正文相同自动判断。核对失败或换账号均不解除发送限制。 */
async function reviewPublication() {
  if (!props.reviewPosts || reviewing.value || !draft.value.needsReview) return;
  const current = draft.value;
  current.error = "";
  reviewing.value = true;
  try {
    const loaded = await props.reviewPosts();
    if (!mounted || current !== draft.value) return;
    reviewed.value = loaded;
    if (!loaded) current.error = "暂时无法核对，请联网后重试。";
  } catch {
    current.error = "暂时无法核对，请联网后重试。";
  } finally {
    reviewing.value = false;
  }
}

/** 本人看过最新列表后再确认。未发出只恢复编辑，保留原可见范围，绝不代为发送。 */
function confirmPublication(published: boolean) {
  if (!reviewed.value || !draft.value.needsReview) return;
  reviewed.value = false;
  if (published) {
    draft.value = buildDraft();
  } else {
    draft.value.needsReview = false;
    void resumeDraft();
  }
}

/** 主动清除仅影响当前标签页未发出的内容，不删除已发布照片或其他卡片的评论。 */
function discardDraft() {
  if (sending.value || reviewing.value || draft.value.uploading || !window.confirm(uiText("清空这条未发布的动态和已选照片？"))) return;
  draft.value = buildDraft();
  reviewed.value = false;
  bodyInput.value?.focus();
}

/** 处理本次选择的照片：先整批检查数量和格式，再顺序上传；中途失败保留已完成的照片。 */
async function addPhotos(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  const owner = session.value;
  const current = draft.value;
  if (!files.length || !actor.value || current.needsReview || props.busy || sending.value || current.uploading) return;
  current.expanded = true;
  if (files.length + current.photos.length > photoLimit) {
    current.error = "最多添加 9 张照片";
    return;
  }
  if (files.some(file => !supportedImages.includes(file.type))) {
    current.error = "请选择 JPG、PNG、GIF 或 WebP 图片";
    return;
  }

  current.error = "";
  current.uploading = true;
  try {
    for (const file of files) {
      if (owner !== session.value || draft.value !== current) return;
      // 离开编辑器后仅接收已在途照片，不再发送同批下一张。
      if (!mounted) {
        current.error = "已停止上传，请补选剩余照片。";
        return;
      }
      if (!hasAccessToken()) {
        current.error = "请重新登录后再分享";
        return;
      }
      // 新照片专属用途，不借用帖子附件或公开直链；保存成功时由服务端绑定到动态。
      const uploaded = await uploadFile(file, "space_image");
      if (owner !== session.value || draft.value !== current) return;
      if (!uploaded.is_image || !uploaded.url) {
        current.error = "照片上传失败，草稿已保留";
        return;
      }
      current.photos.push(uploaded.url);
    }
  } catch {
    current.error = "照片上传失败，草稿已保留";
  } finally {
    current.uploading = false;
  }
}

/** 只发布明确选择了范围的当前动态；未确认、失败或超时时保留输入，不自动重试。 */
async function publish() {
  const owner = session.value;
  const current = draft.value;
  if (!canPublish.value || !current.visibility || !actor.value) return;
  if (!navigator.onLine) {
    current.error = "当前离线，内容已保留。联网后请手动发送。";
    return;
  }
  if (!hasAccessToken()) {
    current.error = "请重新登录后再分享";
    return;
  }

  // 刷新期间范围或正文等已变化时，不能基于旧内容确认公开；点赞、评论变化不阻止编辑。
  if (props.editing && JSON.stringify(buildDraft(props.editing)) !== JSON.stringify(initial)) {
    current.error = "动态已更新，请取消编辑后重新打开";
    return;
  }
  if ((!props.editing || editPatch.value.tags) && (tags.value.length > 12 || tags.value.some(tag => [...tag].length > 32))) {
    current.error = "最多添加 12 个标签，每个不超过 32 个字";
    return;
  }
  if (current.visibility === "public") {
    const prompt = !props.editing ? "这条动态将对所有人公开，确认发布吗？"
      : props.editing.ledger_snapshot ? "保存修改将公开这条动态中的账单信息，确认继续吗？"
      : "这条动态将对所有人公开，确认保存修改吗？";
    if (!window.confirm(uiText(prompt))) return;
  }

  current.error = "";
  current.sending = true;
  try {
    if (props.editing) {
      await updateMoment.mutateAsync({ id: props.editing.id, payload: editPatch.value });
      if (mounted && owner === session.value && draft.value === current) {
        message.success(uiText("动态已更新"));
        emit("saved");
      }
      return;
    }
    const created = await createMoment.mutateAsync({
      entry_date: todayDateString(),
      // 接口要求正文非空，纯图片沿用已有记录的图片说明。
      content: current.content.trim() ? current.content : "图片记录",
      location: current.location,
      tags: tags.value,
      visibility: current.visibility,
      media_urls: [...current.photos],
      mood: "", weather: "", card_theme: "paper", checklist: [],
    });
    if (owner !== session.value || draft.value !== current) return;
    if (!created?.id || created.user_id !== actor.value?.id) {
      current.needsReview = true;
      return;
    }
    draft.value = buildDraft();
    message.success(uiText("动态已发布"));
    if (mounted) emit("published");
  } catch (error) {
    if (owner !== session.value || draft.value !== current) return;
    if (error instanceof ApiError && (error.code === "space_image_invalid" || error.code === "space_image_unavailable")) {
      current.error = "照片不可用，请重新上传。";
      return;
    }
    // 已送达的请求可能在回执丢失前写入；明确拒绝的输入仍能直接修改后重试。
    if (!props.editing && (!(error instanceof ApiError) || !error.status || error.status === 408 || error.status >= 500)) {
      reviewed.value = false;
      current.needsReview = true;
      return;
    }
    current.error = error instanceof ApiError && error.code === "space_save_outcome_unconfirmed"
      ? "保存结果尚未确认，请保留当前输入，先核对云端记录，确认未保存后再重试，避免重复保存"
      : props.editing ? "保存失败，草稿已保留，请重试" : "发布失败，草稿已保留";
  } finally {
    current.sending = false;
  }
}
</script>

<template>
  <section
    class="moment-composer"
    :class="{ 'moment-composer--editing': editing }"
    :aria-label="editing ? uiText('编辑动态') : uiText('发布动态')"
    :aria-busy="busy || sending"
  >
    <div v-if="busy && !actor" class="moment-composer__loading" role="status"></div>
    <RouterLink
      v-else-if="!actor"
      class="moment-composer__guest"
      :to="{ name: 'auth', query: { redirect: route.fullPath } }"
    >
      <EditOutlined aria-hidden="true" />
      <span>{{ uiText('分享此刻的新鲜事…') }}</span>
      <strong>{{ uiText('登录后分享') }}</strong>
    </RouterLink>

    <form v-else @submit.prevent="publish">
      <input
        v-if="editing && initial.title"
        v-model="draft.title"
        class="moment-composer__title"
        :aria-label="uiText('标题（选填）')"
        :placeholder="uiText('标题（选填）')"
        maxlength="160"
        :disabled="sending"
      />
      <div class="moment-composer__line">
        <UiAvatar v-if="!editing" :name="actor.display_name || actor.username" :src="actor.avatar_url" size="md" />
        <button v-if="hasDraft && !draft.expanded" type="button" class="moment-composer__resume" @click="resumeDraft">
          {{ draft.content.trim() || uiText('继续编辑') }}
        </button>
        <textarea
          v-else
          ref="bodyInput"
          v-model="draft.content"
          :aria-label="uiText('动态内容')"
          :placeholder="uiText('分享此刻的新鲜事…')"
          :rows="draft.expanded ? 4 : 1"
          :disabled="busy || sending"
          maxlength="4000"
          :readonly="draft.needsReview"
          @focus="draft.expanded = true"
        ></textarea>
        <input ref="imageInput" type="file" multiple hidden :accept="supportedImages.join(',')" @change="addPhotos" />
        <button
          type="button"
          class="moment-composer__photos"
          :disabled="busy || sending || draft.needsReview || draft.uploading"
          :aria-label="draft.uploading ? uiText('上传中…') : uiText('照片')"
          @click="imageInput?.click()"
        >
          <PictureOutlined aria-hidden="true" />
          <span>{{ draft.uploading ? uiText('上传中…') : uiText('照片') }}</span>
          <span v-if="draft.photos.length">{{ draft.photos.length }}/{{ photoLimit }}</span>
        </button>
      </div>

      <div v-if="hasDraft && (!reviewed || !draft.expanded)" class="moment-composer__draft">
        <span>{{ uiText('草稿仅保留在当前标签页，刷新后清除') }}</span>
        <button v-if="draft.expanded" type="button" :disabled="sending || reviewing || draft.uploading" @click="discardDraft">{{ uiText('清空草稿') }}</button>
        <button v-else type="button" @click="resumeDraft">{{ uiText('继续编辑') }}</button>
      </div>
      <div v-if="draft.expanded" class="moment-composer__options">
        <MomentPhotos v-if="draft.photos.length" v-slot="{ preview, canPreview, thumbnailErrors }" :urls="draft.photos">
          <ul class="moment-composer__gallery">
            <li v-for="(photo, index) in draft.photos" :key="photo + index">
              <button
                type="button"
                class="moment-composer__preview"
                :aria-label="uiText('查看照片 {index} / {count}', { index: index + 1, count: draft.photos.length })"
                :disabled="!canPreview(photo)"
                @click="preview(index)"
              >
                <span v-if="thumbnailErrors.has(photo) || !canPreview(photo)">{{ uiText('图片暂不可用') }}</span>
                <SpacePhoto v-else :src="photo" :alt="uiText('照片')" thumbnail @error="thumbnailErrors.add(photo)" />
              </button>
              <button
                type="button"
                class="moment-composer__remove"
                :aria-label="uiText('移除照片 {index}', { index: index + 1 })"
                :disabled="sending || draft.needsReview || draft.uploading"
                @click="draft.photos.splice(index, 1)"
              >
                <CloseOutlined aria-hidden="true" />
              </button>
            </li>
          </ul>
        </MomentPhotos>
        <div v-if="draft.existingTags.length" class="moment-composer__tags">
          <button
            v-for="(tag, index) in draft.existingTags"
            :key="tag + index"
            type="button"
            :disabled="sending"
            :aria-label="uiText('移除标签 {tag}', { tag })"
            @click="draft.existingTags.splice(index, 1)"
          >#{{ tag }} <CloseOutlined aria-hidden="true" /></button>
        </div>
        <div v-if="!draft.needsReview || draft.location || draft.tags" class="moment-composer__extras">
          <label>
            <EnvironmentOutlined aria-hidden="true" />
            <input
              v-model="draft.location"
              :disabled="sending"
              :readonly="draft.needsReview"
              :aria-label="uiText('地点（选填）')"
              :placeholder="uiText('地点（选填）')"
              maxlength="40"
            />
          </label>
          <label>
            <span aria-hidden="true">#</span>
            <input
              v-model="draft.tags"
              :disabled="sending"
              :readonly="draft.needsReview"
              :aria-label="uiText('标签（选填）')"
              :placeholder="uiText('标签（选填）')"
            />
          </label>
        </div>
        <div v-if="draft.needsReview" class="moment-composer__review" role="alert">
          <template v-if="reviewed">
            <span>{{ uiText('请在下方核对刚才的动态。') }}</span>
            <button type="button" @click="confirmPublication(false)">{{ uiText('未发出，继续编辑') }}</button>
            <button type="button" @click="confirmPublication(true)">{{ uiText('已发出，清空草稿') }}</button>
          </template>
          <template v-else>
            <span>{{ uiText(draft.error || '发布结果未确认，请先核对，避免重复发布。') }}</span>
            <button type="button" :disabled="reviewing" @click="reviewPublication">
              {{ uiText(reviewing ? '正在加载动态…' : '核对我的动态') }}
            </button>
          </template>
        </div>
        <p v-else-if="draft.error" role="alert">{{ uiText(draft.error) }}</p>
        <div class="moment-composer__actions">
          <select v-model="draft.visibility" :aria-label="uiText('可见范围')" :disabled="sending || draft.needsReview" required>
            <option value="" disabled>{{ uiText('选择可见范围') }}</option>
            <option value="friends">{{ uiText('仅互关好友可见') }}</option>
            <option value="public">{{ uiText('所有人可见') }}</option>
          </select>
          <span class="moment-composer__count">{{ draft.content.length }}/4000</span>
          <button
            type="button" class="moment-composer__cancel"
            :disabled="sending || draft.uploading"
            @click="editing ? emit('cancel') : (draft.expanded = false)"
          >
            {{ editing ? uiText('取消编辑') : uiText('收起') }}
          </button>
          <UiButton type="submit" :disabled="!canPublish" :loading="sending">
            {{ submitLabel }}
          </UiButton>
        </div>
      </div>
    </form>
  </section>
</template>

<style scoped lang="scss" src="./MomentComposer.scss"></style>
