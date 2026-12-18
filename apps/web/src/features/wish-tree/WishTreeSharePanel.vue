<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useCurrentUser } from "@/features/auth/queries";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

import { createWishTree, fetchMyWishTree, type SharedWishDraft } from "./shared-api";

type LocalItem = Pick<SharedWishDraft, "kind" | "place" | "text"> & { id: string; photo?: string; targetId?: string };
const props = defineProps<{ shareId?: string; treeTitle?: string; accepting?: boolean; localItems?: LocalItem[] }>();
const route = useRoute();
const router = useRouter();
const currentUser = useCurrentUser();
const ownerId = computed(() => currentUser.data.value?.id ?? "");
const mine = useQuery({
  queryKey: computed(() => queryKeys.wishTreeMine(ownerId.value)),
  queryFn: ({ signal }) => fetchMyWishTree(signal),
  enabled: () => Boolean(ownerId.value) && !props.shareId,
  retry: false,
  staleTime: 0,
  gcTime: 0,
});
const name = ref("我们的圣诞树");
const nativeShare = typeof navigator.share === "function";
const saving = ref(false);
const error = ref("");
const copied = ref(false);
const linkInput = ref<HTMLInputElement>();

function shareRoute(shareId: string) {
  return { name: "wish-tree-shared", hash: `#${shareId}` };
}

const activeShareId = computed(() => props.shareId || mine.data.value?.share_id || "");
const link = computed(() => activeShareId.value
  ? new URL(router.resolve(shareRoute(activeShareId.value)).href, location.origin).href
  : "");

/** 每个主站账号唯一定位一棵树；已建树时后端幂等返回原链接。 */
async function create() {
  if (!ownerId.value || !name.value.trim() || saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    const tree = await createWishTree(name.value.trim());
    await router.push(shareRoute(tree.share_id));
  } catch (cause) {
    error.value = cause instanceof ApiError && cause.code.startsWith("wish_")
      ? cause.message : "建树未完成，请稍后重试。";
  } finally {
    saving.value = false;
  }
}

async function copy() {
  error.value = "";
  try {
    await navigator.clipboard.writeText(link.value);
    copied.value = true;
  } catch {
    linkInput.value?.select();
    error.value = "链接已选中，可以手动复制。";
  }
}
async function distribute() {
  try { await navigator.share({ title: props.treeTitle || mine.data.value?.title || "一起装扮圣诞树", url: link.value }); }
  catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) await copy(); }
}
</script>

<template>
  <section class="wish-tree__sharing" aria-label="分享与我的树">
    <template v-if="shareId">
      <h2>{{ treeTitle || "分享这棵树" }}</h2>
      <p v-if="accepting === false">拿到链接的人都能看。恢复接收前，不能挂新东西。</p>
      <p v-else>拿到链接的人都可以来挂东西，包括收到转发的人。</p>
    </template>
    <template v-else>
      <h2>我的树</h2>
      <template v-if="!ownerId">
        <p>请先登录平行线主站账号。每个账号对应唯一一棵树，换设备或浏览器分享的都是同一条链接。</p>
        <RouterLink class="wish-tree__action" :to="{ name: 'auth', query: { redirect: route.fullPath } }">登录主站</RouterLink>
      </template>
      <p v-else-if="mine.isPending.value">正在找你的树…</p>
      <p v-else-if="mine.isError.value">
        暂时找不到你的树。
        <button type="button" @click="mine.refetch()">重试</button>
      </p>
      <p v-else-if="mine.data.value">
        <RouterLink :to="shareRoute(mine.data.value.share_id)">{{ mine.data.value.title }}</RouterLink>
      </p>
      <form v-else @submit.prevent="create">
        <label class="wish-tree__field">给树起个名字
          <input v-model="name" required maxlength="60" />
        </label>
        <button class="wish-tree__action" type="submit" :disabled="saving || !name.trim()">
          {{ saving ? "正在保存…" : "建树" }}
        </button>
      </form>
    </template>
    <template v-if="link">
      <input ref="linkInput" :value="link" readonly aria-label="许愿树链接" />
      <button class="wish-tree__action" type="button" @click="copy">{{ copied ? "已复制" : "复制链接" }}</button>
      <button v-if="nativeShare" class="wish-tree__action" type="button" @click="distribute">系统分享</button>
      <a v-if="!shareId" :href="link" target="_blank" rel="noopener noreferrer">打开共建树 ↗</a>
    </template>
    <p v-if="error" role="status" class="wish-tree__error">{{ error }}</p>
  </section>
</template>
