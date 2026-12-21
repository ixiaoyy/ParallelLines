<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAdminDraftGuard } from "@/features/admin/useAdminDraftGuard";
import { IS_ADMIN_SITE } from "@/shared/site/links";
import { ApiError, apiSessionRevision } from "@/shared/api/client";
import { currentLocale, uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import { fetchScreenshot } from "./api";
import { kinds, pages, statuses } from "./model";
import type { FeedbackItem, FeedbackKind, FeedbackPage, FeedbackStatus } from "./model";
import { useFeedbackInbox, useSaveFeedback } from "./queries";

const status = ref<FeedbackStatus | "">("");
const kind = ref<FeedbackKind | "">("");
const page = ref<FeedbackPage | "">("");
const history = ref<string[]>([]);
const filters = computed(() => ({
  status: status.value, kind: kind.value, page: page.value, before: history.value.at(-1) ?? "",
}));
const { data, isFetching, isError, refetch } = useFeedbackInbox(filters);
const { mutateAsync, isPending } = useSaveFeedback();
const selected = ref<FeedbackItem>();
const note = ref("");
const decision = ref<FeedbackStatus>("pending");
const imageUrl = ref("");
const imageError = ref(false);
const showImage = ref(false);
const notice = ref("");
const issue = ref("");
const conflict = ref(false);
const canDiscard = useAdminDraftGuard(() => Boolean(selected.value && (
  selected.value.note !== note.value || selected.value.status !== decision.value
)));

watch([status, page, kind], () => { history.value = []; }, { flush: "sync" });
watch([filters, apiSessionRevision], () => {
  selected.value = undefined;
  notice.value = "";
}, { flush: "sync" });

/** 保留打开时的版本；后台刷新不能替另一个管理员覆盖正在编辑的内容。 */
function edit(row?: FeedbackItem) {
  selected.value = row;
  note.value = row?.note ?? "";
  decision.value = row?.status ?? "pending";
  issue.value = notice.value = "";
  conflict.value = false;
  showImage.value = false;
}

/** 切换条目或退出页面时取消读取，销毁仅本次浏览有效的截图地址。 */
watch([selected, showImage], async ([row, visible], _, cleanup) => {
  imageUrl.value = "";
  imageError.value = false;
  if (!row?.has_image || !visible) return;
  const controller = new AbortController();
  let url = "";
  cleanup(() => {
    controller.abort();
    if (url) URL.revokeObjectURL(url);
  });
  try {
    const image = await fetchScreenshot(row.id, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
    if (controller.signal.aborted) return;
    url = URL.createObjectURL(image);
    imageUrl.value = url;
  } catch {
    if (!controller.signal.aborted) imageError.value = true;
  }
});

/** 只保存当前展开的一条；失败保留备注，版本不一致时必须重新载入。 */
async function save() {
  const row = selected.value;
  if (!row || isPending.value || conflict.value) return;
  issue.value = "";
  try {
    await mutateAsync({
      id: row.id, update: { version: row.version, note: note.value.trim(), status: decision.value },
    });
    edit();
    notice.value = uiText("已保存反馈 #{id} 的处理结果。", { id: row.id });
    if (!data.value?.items.length && history.value.length) history.value.pop();
  } catch (err) {
    conflict.value = err instanceof ApiError && err.status === 409;
    issue.value = conflict.value
      ? "其他管理员已更新此反馈。请先复制需保留的备注，再刷新查看最新内容。"
      : "未能确认保存结果，请刷新核对。";
  }
}

/** 手动刷新重新获取服务端版本，清空本页旧的编辑状态。 */
function refresh() {
  if (!canDiscard()) return;
  edit();
  void refetch();
}
</script>

<template>
  <section class="feedback-inbox" :aria-label="uiText('意见反馈')">
    <h1 v-if="IS_ADMIN_SITE">{{ uiText("意见反馈") }}</h1>
    <div class="filters">
      <select v-model="status" :disabled="isPending" :aria-label="uiText('处理状态')">
        <option value="">{{ uiText("全部状态") }}</option>
        <option v-for="(label, key) in statuses" :key="key" :value="key">{{ uiText(label) }}</option>
      </select>
      <select v-model="kind" :disabled="isPending" :aria-label="uiText('反馈类型')">
        <option value="">{{ uiText("全部类型") }}</option>
        <option v-for="(label, key) in kinds" :key="key" :value="key">{{ uiText(label) }}</option>
      </select>
      <select v-model="page" :disabled="isPending" :aria-label="uiText('来源页面')">
        <option value="">{{ uiText("全部来源") }}</option>
        <option v-for="(label, key) in pages" :key="key" :value="key">{{ uiText(label) }}</option>
      </select>
      <UiButton tone="subtle" :disabled="isFetching || isPending" @click="refresh">{{ uiText("刷新") }}</UiButton>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="isError" role="alert">{{ uiText("反馈读取失败，请刷新重试。") }}</p>
    <p v-else-if="!data" role="status">{{ uiText("正在读取反馈…") }}</p>
    <p v-else-if="!data.items.length" role="status">{{ uiText("没有符合条件的反馈。") }}</p>
    <article v-for="row in data?.items" v-else :key="row.id">
      <button class="summary" :aria-expanded="selected?.id === row.id" :disabled="isPending"
        @click="canDiscard() && edit(selected?.id === row.id ? undefined : row)">
        <span class="state" :class="row.status">{{ uiText(statuses[row.status]) }}</span>
        <span class="main">
          <strong>{{ row.content }}</strong>
          <span>#{{ row.id }} · {{ uiText(kinds[row.kind]) }} · {{ uiText(row.page ? pages[row.page] : "未附带页面") }}
            <template v-if="row.has_image"> · {{ uiText("有截图") }}</template>
          </span>
        </span>
        <time :datetime="row.created_at">{{ new Date(row.created_at).toLocaleString(currentLocale) }}</time>
        <span class="action">{{ uiText(selected?.id === row.id ? "收起" : "查看处理") }}</span>
      </button>
      <form v-if="selected?.id === row.id" @submit.prevent="save">
        <div class="detail">
          <p class="content">{{ row.content }}</p>
          <p>{{ uiText("联系方式") }}：{{ row.email ?? uiText("未填写") }}</p>
          <p v-if="row.handler_id">{{ uiText("上次处理") }}：#{{ row.handler_id }} · {{ new Date(row.updated_at).toLocaleString(currentLocale) }}</p>
          <template v-if="row.has_image">
            <UiButton tone="subtle" type="button" @click="showImage = !showImage">{{ uiText(showImage ? "收起截图" : "查看截图") }}</UiButton>
            <p v-if="imageError" role="alert">{{ uiText("截图读取失败，请收起后重试。") }}</p>
            <a v-else-if="imageUrl" :href="imageUrl" target="_blank" rel="noopener noreferrer">
              <img :src="imageUrl" :alt="uiText('截图预览')" />
            </a>
            <p v-else-if="showImage" role="status">{{ uiText("正在读取截图…") }}</p>
          </template>
        </div>
        <div class="editor">
          <label>{{ uiText("内部备注") }}<textarea v-model="note" maxlength="2000" rows="4" :disabled="isPending" /></label>
          <div class="controls">
            <select v-model="decision" :disabled="isPending" :aria-label="uiText('更新处理状态')">
              <option v-for="(label, key) in statuses" :key="key" :value="key">{{ uiText(label) }}</option>
            </select>
            <UiButton type="submit" :disabled="isPending || conflict || (decision === selected.status && note.trim() === selected.note)">{{ uiText(isPending ? "保存中…" : "保存处理结果") }}</UiButton>
          </div>
          <p v-if="issue" role="alert">{{ uiText(issue) }}</p>
        </div>
      </form>
    </article>
    <nav v-if="history.length || data?.next_cursor" :aria-label="uiText('反馈翻页')">
      <UiButton tone="subtle" :disabled="!history.length || isPending || isFetching" @click="history.pop()">{{ uiText("上一页") }}</UiButton>
      <UiButton tone="subtle" :disabled="!data?.next_cursor || isPending || isFetching" @click="data?.next_cursor && history.push(data.next_cursor)">{{ uiText("下一页") }}</UiButton>
    </nav>
  </section>
</template>

<style scoped lang="scss" src="./FeedbackInbox.scss"></style>
