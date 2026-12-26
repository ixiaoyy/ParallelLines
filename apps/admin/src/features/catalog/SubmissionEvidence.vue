<script setup lang="ts">
import { apiGet, apiSessionRevision, type ApiSchema, UiButton, uiText } from "@management";
import { onUnmounted, ref, shallowRef, watch } from "vue";

const props = defineProps<{ id: string }>();
type Evidence = ApiSchema<"CatalogReviewEvidence">;
const evidence = shallowRef<Evidence>();
const status = ref<"closed" | "loading" | "ready" | "failed">("closed");
const sources = {
  catalog: "公开目录", hidden: "隐藏目录", pending: "其他待审", rejected: "曾被拒绝",
};
const reasons = {
  same: "地址相同", variant: "仅推广参数不同", route: "路径相同，参数或锚点不同", different: "地址不同",
};
let request: AbortController | undefined;

/** 不沿用其他管理员、其他投稿或已收起面板的结果。 */
function close() {
  request?.abort();
  request = undefined;
  evidence.value = undefined;
  status.value = "closed";
}

/** 按需读取当前快照；读取失败不视为无重复，不触发任何审核写入。 */
async function load() {
  close();
  const current = request = new AbortController();
  status.value = "loading";
  try {
    const result = await apiGet<Evidence>("/admin/catalog/submissions/" + encodeURIComponent(props.id) + "/evidence", {
      signal: AbortSignal.any([current.signal, AbortSignal.timeout(12000)]), cache: "no-store", redirect: "error",
    });
    if (current !== request) return;
    if (result.submission_id !== props.id) throw new Error("stale_submission");
    evidence.value = result;
    status.value = "ready";
  } catch {
    if (current === request) status.value = "failed";
  }
}

watch([apiSessionRevision, () => props.id], close, { flush: "sync" });
onUnmounted(close);
</script>

<template>
  <div class="review-evidence">
    <UiButton v-if="status==='closed'" tone="subtle" @click="load">{{ uiText("核对重复投稿") }}</UiButton>
    <section v-else :aria-label="uiText('审核依据')" :aria-busy="status==='loading'">
      <header>
        <strong>{{ uiText("审核依据") }} · #{{ id }}</strong>
        <UiButton tone="ghost" @click="close">{{ uiText("收起") }}</UiButton>
      </header>
      <p v-if="status==='loading'" role="status">{{ uiText("正在读取投稿…") }}</p>
      <template v-else-if="status==='failed'">
        <p role="alert">{{ uiText("请检查网络或管理员权限后重试。") }}</p>
        <UiButton tone="subtle" @click="load">{{ uiText("重新加载") }}</UiButton>
      </template>
      <template v-else-if="evidence">
        <p v-if="!evidence.matches.length">{{ uiText("未匹配到同名或相同路径的记录，仍需人工核对。") }}</p>
        <template v-else>
          <p>{{ uiText("找到 {count} 条线索。请核对版本和实际入口，同名或同路径不代表重复。",{count:evidence.matches.length}) }}</p>
          <ul>
            <li v-for="item in evidence.matches" :key="item.source+item.id">
              <div>
                <strong>{{ item.name }}</strong>
                <small>{{ uiText(sources[item.source]) }} #{{ item.id }} · {{ item.category }}</small>
              </div>
              <span>{{ item.same_name ? uiText("名称相同") : uiText("名称不同") }} · {{ uiText(reasons[item.address]) }}</span>
            </li>
          </ul>
        </template>
        <small>{{ uiText("按名称和网址比对目录、待审及已拒记录。未访问外站，不会自动通过或拒绝。") }}</small>
      </template>
    </section>
  </div>
</template>

<style scoped lang="scss">
.review-evidence {
  margin: 0 0 1rem;
  section { padding:.75rem 1rem; background:var(--bg-subtle); border:1px solid var(--catalog-border); border-radius:.55rem; }
  header, li { display:flex; align-items:center; justify-content:space-between; gap:.65rem; flex-wrap:wrap; }
  p { margin:.3rem 0 .6rem; font-size:.9rem; }
  small { display:block; color:var(--catalog-muted); font-size:.83rem; }
  ul { max-height:20rem; overflow:auto; margin:.45rem 0 .8rem; padding:0; list-style:none; }
  li { border-top:1px solid var(--catalog-border); padding:.7rem 0; overflow-wrap:anywhere; font-size:.9rem; }
  li strong { color:var(--title); }
}
</style>
