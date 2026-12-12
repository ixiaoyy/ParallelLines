<script setup lang="ts">
import { CloseOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, toRef, watch } from "vue";
import { useRoute } from "vue-router";

import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import { useCurrentUser } from "@/features/auth/queries";
import { ApiError } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import { relativeTime } from "@/shared/lib/format";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiButton from "@/shared/ui/Button.vue";
import { useMomentDrafts, type CommentPosition } from "../momentDrafts";
import { useSpaceComments } from "../queries";
import type { SpaceComment } from "../model";

const props = defineProps<{ entryId: string; friendsAuthorId?: string; restore: CommentPosition | null }>();
const open = defineModel<boolean>("open", { required: true });
// 评论按动态 ID 保存在当前账号的内存中。只在有输入、写请求或待核对状态时占用一个位置。
const session = useMomentDrafts();
const owner = session.value;
const entryKey = props.entryId;
const state = owner.comments.get(entryKey) ?? reactive({
  friendsAuthorId: props.friendsAuthorId,
  content: "", error: "", needsReview: false, sending: false, unavailable: false,
});
const draft = toRef(state, "content");
const needsReview = toRef(state, "needsReview");
watch([draft, needsReview], ([text, pending]) => {
  if (owner !== session.value) return;
  if (text || pending) owner.comments.set(entryKey, state);
  else owner.comments.delete(entryKey);
}, { flush: "sync" });
const route = useRoute();
const me = useCurrentUser();
const viewer = computed(() => me.data.value?.id ?? "");
const panel = ref<HTMLElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const startBefore = ref(props.restore?.before ?? null);
const { list, send, remove } = useSpaceComments(() => props.entryId, viewer, startBefore);
const comments = computed(() => list.data.value?.pages.flatMap(page => page.items) ?? []);
const busy = computed(() => state.sending || send.isPending.value || remove.isPending.value);
// 外层评论开关与面板关闭按钮共用同一写入状态，避免正在发送或删除时卸载。
defineExpose({ busy });
const input = ref<HTMLTextAreaElement | null>(null);
const refreshed = ref(false);
const error = toRef(state, "error");
const unavailable = toRef(state, "unavailable");
const denied = computed(() => unavailable.value || noAccess(list.error.value));
const canSend = computed(() => Boolean(viewer.value && draft.value.trim()) && !needsReview.value
  && !denied.value && !busy.value && !list.isFetching.value && list.isSuccess.value);

/** 点击评论人时记下该页的实际游标与链接相对视口的位置；新标签页、原地链接不改变返回点。 */
function rememberComment(event: MouseEvent, item: SpaceComment) {
  const historyIndex = window.history.state?.position;
  const link = event.currentTarget;
  if (owner !== session.value || typeof historyIndex !== "number" || !(link instanceof HTMLAnchorElement) ||
      link.href === window.location.href) return;
  const pages = list.data.value?.pages ?? [];
  const index = pages.findIndex(page => page.items.some(row => row.id === item.id));
  if (index < 0) return;
  owner.commentPosition = {
    historyIndex, path: route.fullPath, entryId: entryKey, commentId: item.id,
    before: index > 0 ? pages[index - 1].next_before : startBefore.value,
    top: link.getBoundingClientRect().top,
  };
}

// 只对这次后退做一次校正。先等路由恢复原滚动值，慢请求期间用户主动翻动或离开时让出控制。
const missing = ref(false);
if (props.restore) {
  const mark = props.restore;
  const intent = new AbortController();
  let initialY: number | undefined;
  let finished = false;
  onMounted(() => {
    const cancel = () => intent.abort();
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      window.addEventListener(type, cancel, { passive: true, signal: intent.signal });
    }
    requestAnimationFrame(() => { initialY = window.scrollY; });
  });
  onBeforeUnmount(() => intent.abort());
  watch([list.isFetching, list.isPending], async ([fetching, pending]) => {
    if (fetching || pending || finished || intent.signal.aborted) return;
    if (initialY !== undefined && window.scrollY !== initialY) {
      intent.abort();
      return;
    }
    const found = comments.value.some(item => item.id === mark.commentId);
    // 首屏新增评论把目标挤出时最多补读一页。较早页按原游标直接定位，不连续翻页。
    if (!found && !mark.before && list.isSuccess.value && list.hasNextPage.value && list.data.value?.pages.length === 1) {
      void list.fetchNextPage({ cancelRefetch: false });
      return;
    }
    finished = true;
    missing.value = !found && list.isSuccess.value;
    await nextTick();
    requestAnimationFrame(() => {
      if (intent.signal.aborted || !panel.value || session.value !== owner || route.fullPath !== mark.path) return;
      intent.abort();
      const target = panel.value.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(mark.commentId)}"]`);
      // 被删、被屏蔽、无权限或失败只定位面板自身，不跳到相邻人的评论。
      const anchor = target ?? panel.value;
      // 较早页多一行吸顶操作。原作者若靠近上沿，至少让链接完整露在两层导航下方。
      const inset = parseFloat(getComputedStyle(panel.value).scrollMarginTop);
      const barHeight = startBefore.value ? heading.value?.parentElement?.offsetHeight ?? 0 : 0;
      const top = Math.min(Math.max(inset + barHeight, mark.top), window.innerHeight - anchor.offsetHeight);
      window.scrollBy({ top: anchor.getBoundingClientRect().top - (target ? top : window.innerHeight * 0.25), behavior: "instant" });
      target?.focus({ preventScroll: true });
    });
  }, { immediate: true });
}

/** 离开旧评论窗口时重新从最新页读取；输入仍是这条动态的同一份草稿。 */
function showLatest() {
  missing.value = false;
  startBefore.value = null;
}

/** 从吸顶的返回按钮回到评论开头；收回较早页时不让浏览器把焦点带到下一条动态。 */
function backToLatest() {
  showLatest();
  panel.value?.scrollIntoView({ behavior: "instant", block: "start" });
  heading.value?.focus({ preventScroll: true });
}

/** 撤销或确认发送后移除这条草稿。响应可能比编辑面板存活更久，不能清掉新会话的内容。 */
function clearDraft() {
  if (owner.comments.get(entryKey) === state) owner.comments.delete(entryKey);
  draft.value = "";
  error.value = "";
  needsReview.value = false;
  refreshed.value = false;
}

watch([viewer, () => props.entryId], () => {
  clearDraft();
  unavailable.value = false;
});
watch(denied, value => {
  if (value) clearDraft();
});

/** 动态消失或权限变化时立即停止显示旧评论。 */
function noAccess(reason: unknown) {
  return reason instanceof ApiError && [401, 403, 404].includes(reason.status);
}

/** 重新读取成功才进入人工核对；相同内容可能是不同评论，不用文本推断已发出。 */
async function refreshComments() {
  const author = viewer.value;
  const entryId = props.entryId;
  // 回执核对要看最新一页，不能把之前阅读的旧页当作发送结果。
  if (needsReview.value && startBefore.value) {
    showLatest();
    await nextTick();
  }
  const result = await list.refetch({ cancelRefetch: false });
  if (owner !== session.value || !result.isSuccess || author !== viewer.value || entryId !== props.entryId) return;
  error.value = "";
  refreshed.value = needsReview.value;
}

/** 用户核对未发出后才能继续编辑，不在解除限制时重发。 */
async function resumeDraft() {
  needsReview.value = false;
  refreshed.value = false;
  await nextTick();
  input.value?.focus();
}

/** 提交当前动态的一条评论；确认成功才清空，失败时不自动重发。 */
async function submitComment() {
  const author = viewer.value;
  const entryId = props.entryId;
  if (!canSend.value || owner !== session.value) return;
  if (!navigator.onLine) {
    error.value = "当前离线，内容已保留。联网后请手动发送。";
    return;
  }
  state.sending = true;
  error.value = "";
  try {
    await send.mutateAsync(draft.value.trim());
    if (owner === session.value && author === viewer.value && entryId === props.entryId) {
      clearDraft();
      showLatest();
    }
  } catch (reason) {
    if (owner !== session.value || author !== viewer.value || entryId !== props.entryId ||
        owner.comments.get(entryKey) !== state) return;
    if (noAccess(reason)) {
      // 回执可能晚于本面板卸载；此时仍需清除重新打开的同一条草稿。
      clearDraft();
      unavailable.value = true;
      return;
    }
    // 明确拒绝的输入可以直接修改后重试；网络中断、超时和服务端异常可能已实际写入。
    if (reason instanceof ApiError && reason.status >= 400 && reason.status < 500 && reason.status !== 408) {
      error.value = reason.message;
    } else {
      needsReview.value = true;
    }
  } finally {
    state.sending = false;
  }
}

/** 服务端返回的删除权限控制入口；动作仅针对用户确认的单条评论。 */
async function deleteComment(item: SpaceComment) {
  if (owner !== session.value || !item.can_delete || busy.value || needsReview.value || !window.confirm(uiText("确定删除这条评论？"))) return;
  error.value = "";
  try {
    if (!await remove.mutateAsync(item.id)) error.value = "删除失败，请重试。";
  } catch (reason) {
    error.value = "删除失败，请重试。";
    if (noAccess(reason)) await list.refetch();
  }
}
</script>

<template>
  <section ref="panel" class="moment-comments" :aria-label="uiText('动态评论')" @keydown.esc.stop="!busy && (open = false)">
    <div class="comments-head" :class="{ 'comments-head--older': startBefore && !denied }">
      <strong ref="heading" tabindex="-1">{{ uiText('评论') }}</strong>
      <button v-if="startBefore && !denied" type="button" class="latest-comments" :disabled="busy" @click="backToLatest">
        {{ uiText('返回最新评论') }}
      </button>
      <button type="button" :disabled="busy" :aria-label="uiText('收起评论')" @click="open = false">
        <CloseOutlined aria-hidden="true" />
      </button>
    </div>
    <p v-if="denied" role="status">{{ uiText('动态已不可见，无法查看评论。') }}</p>
    <template v-else>
      <!-- 从别的页面回来先复核访问权，拿到允许的评论列表后才挂载草稿。 -->
      <form v-if="viewer && list.data.value" class="comment-form" :class="{ 'has-draft': draft.length }" @submit.prevent="submitComment">
        <textarea
          ref="input"
          v-model="draft"
          :aria-label="uiText('评论内容')"
          :placeholder="uiText('说说你的想法…')"
          maxlength="500"
          rows="1"
          :readonly="needsReview"
          :disabled="state.sending"
          @keydown.ctrl.enter.prevent="!$event.isComposing && submitComment()"
          @keydown.meta.enter.prevent="!$event.isComposing && submitComment()"
        ></textarea>
        <div class="comment-submit">
          <span v-if="draft.length">{{ draft.length }} / 500</span>
          <UiButton size="sm" type="submit" :disabled="!canSend" :loading="state.sending">{{ uiText('发送评论') }}</UiButton>
        </div>
      </form>
      <RouterLink v-else-if="!viewer && !me.isLoading.value" class="comment-login" :to="{ name: 'auth', query: { redirect: route.fullPath } }">
        {{ uiText('登录后参与评论') }}
      </RouterLink>
      <div v-if="needsReview" class="comment-review" role="alert">
        <template v-if="refreshed">
          <span>{{ uiText("评论已刷新，请核对刚才的内容是否已发出。") }}</span>
          <button type="button" @click="resumeDraft">{{ uiText("未发出，继续编辑") }}</button>
          <button type="button" @click="clearDraft">{{ uiText("已发出，清空草稿") }}</button>
        </template>
        <template v-else>
          <span>{{ uiText("评论发送结果未确认，请先刷新核对再重试。") }}</span>
          <button type="button" :disabled="list.isFetching.value" @click="refreshComments">{{ uiText("刷新评论") }}</button>
        </template>
      </div>
      <p v-else-if="error" role="alert">
        {{ uiText(error) }}
        <button type="button" :disabled="list.isFetching.value" @click="refreshComments">{{ uiText('刷新评论') }}</button>
      </p>
      <p v-if="missing && !list.isError.value" role="status">{{ uiText('刚才的评论不在当前列表中。') }}</p>
      <p v-if="list.isPaused.value" role="status">{{ uiText('当前离线，联网后继续加载评论。') }}</p>
      <p v-else-if="list.isLoading.value" role="status">{{ uiText('正在加载评论…') }}</p>
      <p v-else-if="list.isError.value && !list.isFetchNextPageError.value" role="alert">
        {{ uiText('评论暂时无法加载') }}
        <button v-if="!needsReview" type="button" @click="refreshComments">{{ uiText('重试') }}</button>
      </p>
      <ol v-else-if="comments.length" class="comment-list">
        <li v-for="item in comments" :key="item.id">
          <UiAvatar :name="item.author.display_name || item.author.username" :src="item.author.avatar_url" size="sm" loading="lazy" decoding="async" />
          <div>
            <div class="comment-meta">
              <RouterLink
                :data-comment-id="item.id"
                :to="{ name: 'user-profile', params: { id: item.author.id }, query: { view: 'space' } }"
                @click.left.exact="rememberComment($event, item)"
              >
                {{ item.author.display_name || item.author.username }}
              </RouterLink>
              <OperatorIdentityBadge :is-persona="item.author.is_persona" :kind="item.author.persona_kind" />
              <time :datetime="item.created_at">{{ relativeTime(item.created_at) }}</time>
              <button v-if="item.can_delete" type="button" :disabled="busy || needsReview || list.isFetching.value" :aria-label="uiText('删除评论')" @click="deleteComment(item)">
                <DeleteOutlined aria-hidden="true" />
              </button>
            </div>
            <p class="comment-body">{{ item.content }}</p>
          </div>
        </li>
      </ol>
      <p v-else-if="!missing" role="status">{{ uiText('还没有评论') }}</p>
      <button
        v-if="list.hasNextPage.value"
        class="older-comments"
        type="button"
        :disabled="busy || list.isFetching.value"
        @click="list.fetchNextPage()"
      >
        {{ list.isFetchNextPageError.value ? uiText('更早的评论加载失败，点击重试') : list.isFetchingNextPage.value ? uiText('正在加载评论…') : uiText('查看更早的评论') }}
      </button>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./MomentComments.scss"></style>
