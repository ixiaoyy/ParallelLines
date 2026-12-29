<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { useCurrentUser } from "@/features/auth/queries";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

import type { SharedWishDraft } from "@/features/wish-tree/shared-api";
import {
  addSharedWishItem, createGuestWishTree, createWishAccess, createWishTree,
  fetchMyWishTree, localPublishId,
} from "./shared-api";
import { beginAnotherTree, invitationUrl, ownedTrees, previousTree, selectOwnedTree } from "../.pinned/wish-tree/utils/inviteIdentity";

type LocalItem = Pick<SharedWishDraft,"kind"|"place"|"text"> & {id:string;photo?:string;targetId?:string};
const props = defineProps<{ shareId?: string; treeTitle?: string; accepting?: boolean; localItems?: LocalItem[] }>();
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
const recent=ref(previousTree());
const intent=ref<string>();
const chosen=ref<string[]>([]);
const options=computed(()=>(props.localItems??[]).filter(i=>i.kind==="photo"||i.kind==="card"&&!i.targetId));
const nativeShare=typeof navigator.share==="function";
const saving = ref(false);
const error = ref("");
const copied = ref(false);
const linkInput = ref<HTMLInputElement>();

function shareRoute(shareId: string) {
  return { name: "wish-tree-shared", hash: `#${shareId}` };
}

const link = computed(() => props.shareId
  ? new URL(router.resolve(shareRoute(props.shareId)).href, location.origin).href
  : !ownerId.value && recent.value ? invitationUrl(recent.value) : "");

/** 账号树保留原入口；匿名邀请返回可转发的链接，原样片只发布明确勾选的挂件。 */
async function create() {
  if (!name.value.trim() || saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    const guest=!ownerId.value;
    const tree = guest ? (recent.value ? {share_id:recent.value} : await createGuestWishTree(name.value.trim(),intent.value)) : await createWishTree(name.value.trim());
    if (!guest) {await router.push(shareRoute(tree.share_id));return;}
    recent.value=tree.share_id;
    const access=createWishAccess(tree.share_id,()=>localStorage);
    // 只送勾选的本地独立卡片和照片；原样片留在此页，部分成功后只重试余项。
    for(const item of options.value.filter(i=>chosen.value.includes(i.id))){
      const file=item.photo?new File([await (await fetch(item.photo,{signal:AbortSignal.timeout(20000)})).blob()],"photo"):undefined;
      await addSharedWishItem(access,{request_id:localPublishId(item),kind:item.kind,place:item.place,text:item.text},file);
      chosen.value=chosen.value.filter(id=>id!==item.id);
    }
  } catch (cause) {
    error.value = cause instanceof ApiError && cause.code.startsWith("wish_")
      ? cause.message : cause instanceof DOMException && ["SecurityError","QuotaExceededError"].includes(cause.name)
      ? "请允许此站点保存本机管理凭据，再生成邀请。" : "邀请未完成，剩余内容可以重试。";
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
  try{await navigator.share({title:props.treeTitle||"一起装扮圣诞树",url:link.value});}
  catch(cause){if(!(cause instanceof DOMException && cause.name==="AbortError"))await copy();}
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
      <p v-if="ownerId && mine.isPending.value">正在找你的树…</p>
      <p v-else-if="ownerId && mine.isError.value">
        暂时找不到你的树。
        <button type="button" @click="mine.refetch()">重试</button>
      </p>
      <p v-else-if="ownerId && mine.data.value">
        <RouterLink :to="shareRoute(mine.data.value.share_id)">{{ mine.data.value.title }}</RouterLink>
      </p>
      <form v-else @submit.prevent="create">
        <p v-if="!ownerId">不用登录。拿到链接的人都能参加；只有勾选的内容会共享。</p>
        <label v-if="!ownerId && recent && ownedTrees().length" class="wish-tree__field">正在邀请到
          <select v-model="recent" :disabled="saving" @change="recent && selectOwnedTree(recent); chosen=[]">
            <option v-for="t in ownedTrees()" :key="t.id" :value="t.id">{{t.title}}</option>
          </select>
        </label>
        <fieldset v-if="!ownerId && options.length" :disabled="saving">
          <legend>带上本页的内容（可不选）</legend>
          <label v-for="item in options" :key="item.id" class="wish-tree__field">
            <input v-model="chosen" type="checkbox" :value="item.id" />{{ item.kind==="photo"?"照片 "+item.id:item.text }}
          </label>
        </fieldset>
        <label v-if="ownerId || !recent" class="wish-tree__field">给树起个名字
          <input v-model="name" required maxlength="60" />
        </label>
        <button v-if="ownerId || !recent || chosen.length" class="wish-tree__action" type="submit" :disabled="saving || !name.trim()">
          {{ saving ? "正在保存…" : ownerId ? "建树" : recent ? "共享勾选的内容" : "创建免登录邀请" }}
        </button>
      </form>
    </template>
    <template v-if="link">
      <input ref="linkInput" :value="link" readonly aria-label="许愿树链接" />
      <button class="wish-tree__action" type="button" @click="copy">{{ copied ? "已复制" : "复制链接" }}</button>
      <button v-if="nativeShare" class="wish-tree__action" type="button" @click="distribute">系统分享</button>
      <a v-if="!shareId" :href="link" target="_blank" rel="noopener noreferrer">打开共建树 ↗</a>
      <button v-if="!shareId && !ownerId" type="button" :disabled="saving"
        @click="intent=beginAnotherTree();recent=null;name='';chosen=[]">另建一棵</button>
    </template>
    <p v-if="error" role="status" class="wish-tree__error">{{ error }}</p>
  </section>
</template>
