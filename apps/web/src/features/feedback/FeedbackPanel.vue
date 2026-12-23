<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { ApiError } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import { submitFeedback } from "./api";
import { kinds, pages } from "./model";
import type { FeedbackKind, FeedbackPage } from "./model";

const props = defineProps<{ page: FeedbackPage | null; centered?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const done = ref<HTMLButtonElement>();
const input = ref<HTMLInputElement>();
const kind = ref<FeedbackKind>("bug");
const content = ref("");
const email = ref("");
const attached = ref(true);
const file = ref<File | null>(null);
const preview = ref("");
const error = ref("");
const busy = ref(false);
const sent = ref(false);
const page = computed(() => attached.value ? props.page : null);
const controller = new AbortController();
let submissionId = "";

// 仅未改动的失败重试沿用原标识，换图、编辑或取消来源后都属于新的提交。
watch([kind, content, email, page, file], () => {
  submissionId = "";
  error.value = "";
}, { flush: "sync" });

/** 图片仅在本地预览；替换或移除时释放旧引用，直到发送才上传。 */
function selectImage(image?: File) {
  if (busy.value) return;
  if (input.value) input.value.value = "";
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = "";
  file.value = null;
  error.value = "";
  if (!image) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(image.type) || !image.size || image.size > 5 * 1024 * 1024) {
    error.value = "请选择一张不超过 5 MB 的静态 JPG、PNG 或 WebP 图片。";
    return;
  }
  file.value = image;
  preview.value = URL.createObjectURL(image);
}

/** 仅在用户明确提交时发送；超时保留表单，手动重试不会生成重复记录。 */
async function submit() {
  if (busy.value || sent.value) return;
  if (!content.value.trim()) {
    error.value = "请填写反馈内容。";
    return;
  }
  busy.value = true;
  error.value = "";
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
  try {
    submissionId ||= crypto.randomUUID();
    await submitFeedback({
      kind: kind.value, content: content.value.trim(), email: email.value.trim() || null,
      page: page.value, submission_id: submissionId,
    }, file.value, signal);
    sent.value = true;
    await nextTick();
    done.value?.focus();
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 429) error.value = "提交太频繁，请稍后再试。";
    else if (cause instanceof ApiError && cause.code.startsWith("wish_photo_")) error.value = "截图无法读取，请换一张不超过 2400 万像素的静态图片。";
    else if (cause instanceof ApiError && cause.status === 422) error.value = "请检查反馈内容和邮箱格式。";
    else error.value = "未能确认提交结果，请重试。";
  } finally {
    busy.value = false;
  }
}

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => {
  controller.abort();
  dialog.value?.close();
  if (preview.value) URL.revokeObjectURL(preview.value);
});
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="pl-feedback" :class="{ centered }" aria-labelledby="pl-feedback-title" @cancel.prevent="!busy && emit('close')">
      <div v-if="sent" class="receipt" role="status">
        <img src="./feedback-cat.svg" alt="" width="124" height="88" />
        <h2 id="pl-feedback-title">{{ uiText("已收到你的反馈") }}</h2>
        <p>{{ uiText("谢谢你帮我们改进平行线。") }}</p>
        <button ref="done" type="button" class="send" @click="emit('close')">{{ uiText("完成") }}</button>
      </div>
      <form v-else @submit.prevent="submit">
        <header>
          <div>
            <h2 id="pl-feedback-title" tabindex="-1" :autofocus="centered">{{ uiText("意见反馈") }}</h2>
            <p>{{ uiText("无需登录，反馈仅管理员可见") }}</p>
          </div>
          <img src="./feedback-cat.svg" alt="" width="122" height="86" />
          <button type="button" class="close" :disabled="busy" :aria-label="uiText('关闭')" @click="emit('close')">
            <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
          </button>
        </header>
        <fieldset :disabled="busy">
          <legend>{{ uiText("反馈类型") }}</legend>
          <label v-for="(label, key) in kinds" :key="key" :class="{ checked: kind === key }">
            <input v-model="kind" type="radio" name="kind" :value="key" />
            <svg v-if="key === 'bug'" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="15" rx="6"/><path d="m8 3 2 3m6-3-2 3M6 12h12M3 8l3 2M2 14h4m-3 6 3-3M21 8l-3 2m4 4h-4m3 6-3-3"/></svg>
            <svg v-else-if="key === 'suggestion'" viewBox="0 0 24 24"><path d="M9 18h6c0-4 4-4 4-9a7 7 0 1 0-14 0c0 5 4 5 4 9ZM10 21.5h4M13 5.5q2.5.5 3 3"/></svg>
            <svg v-else viewBox="0 0 24 24"><path d="M21 11c0 6-6 9-11 8l-6 2 1.5-5C-1 9 6 3 12 3c5 0 9 3 9 8Z"/></svg>
            {{ uiText(label) }}
          </label>
        </fieldset>
        <div>
          <label for="feedback-text">{{ uiText("反馈内容") }}</label>
          <div class="message">
            <textarea id="feedback-text" v-model="content" maxlength="2000" rows="4" :disabled="busy" required
              :placeholder="uiText(kind === 'bug' ? '在哪里遇到了问题？当时发生了什么？' : '说说你的想法…')" />
            <div class="image-row">
              <input ref="input" type="file" hidden accept="image/png,image/jpeg,image/webp" @change="selectImage(input?.files?.[0])" />
              <template v-if="preview">
                <img :src="preview" :alt="uiText('截图预览')" />
                <button type="button" :disabled="busy" @click="selectImage()">{{ uiText("移除截图") }}</button>
              </template>
              <button v-else type="button" :disabled="busy" @click="input?.click()">
                <svg viewBox="0 0 24 24"><path d="M13 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 16l5-5 4 4 4-4 1 1M19 15v7m-3.5-3.5h7"/><circle cx="9" cy="8" r="1"/></svg>
                {{ uiText("添加截图") }}
              </button>
              <small v-if="preview">{{ uiText("请遮挡隐私信息") }}</small>
              <small v-else-if="content.length > 1800">{{ content.length }}/2000</small>
            </div>
          </div>
        </div>
        <div>
          <label for="feedback-contact">{{ uiText("联系方式") }} <small>{{ uiText("（选填）") }}</small></label>
          <div class="email">
            <svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 7 9-7"/></svg>
            <input id="feedback-contact" v-model="email" type="email" autocomplete="email" :disabled="busy" maxlength="254" :placeholder="uiText('留下邮箱，方便我们回复你')" />
          </div>
        </div>
        <p v-if="error" role="alert">{{ uiText(error) }}</p>
        <footer>
          <label v-if="props.page"><input v-model="attached" :disabled="busy" type="checkbox" />
            {{ uiText("附带当前页面：{page}", { page: uiText(pages[props.page]) }) }}
          </label>
          <button class="send" type="submit" :disabled="busy">
            <svg viewBox="0 0 24 24"><path d="M22 2 2 10l8 4 4 8 8-20ZM10 14 22 2"/></svg>
            {{ uiText(busy ? "提交中…" : "提交反馈") }}
          </button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped lang="scss" src="./FeedbackPanel.scss"></style>
