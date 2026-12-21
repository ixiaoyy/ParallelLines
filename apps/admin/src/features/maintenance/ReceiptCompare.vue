<script setup lang="ts">
import LocalPicker from "../LocalPicker.vue";
import { computed, ref } from "vue";
import { uiText as t, UiButton } from "@management";
import { versions, type VersionRow } from "./receipts";

const primary = ref<VersionRow[]>([]);
const secondary = ref<VersionRow[]>([]);
const pending = ref(false);
const error = ref("");
const materials = { packagePath: "安装包", sourcePath: "对应源码", licensePath: "许可证", noticePath: "归属说明" };
const id = (item: VersionRow) => item.kind + ":" + item.product;
const rows = computed(() => {
  const left = new Map(primary.value.map(row => [id(row), row]));
  const right = new Map(secondary.value.map(row => [id(row), row]));
  return Array.from(new Set([...left.keys(), ...right.keys()])).map(key => {
    const a = left.get(key), b = right.get(key);
    const changed = a && b && (a.revision !== b.revision || a.version !== b.version ||
      JSON.stringify(a.files) !== JSON.stringify(b.files));
    return { key, title: a?.product ?? b?.product ?? "", kind: a?.kind ?? b?.kind ?? "", a, b, changed };
  });
});

async function read(event: Event, compare: boolean) {
  const input = event.target as HTMLInputElement;
  if (!input.files?.length) return;
  pending.value = true;
  error.value = "";
  try {
    const batch = await versions([...input.files]);
    if (new Set(batch.map(id)).size !== batch.length) throw new Error(t("同类版本重复，请分别放入两次记录。"));
    if (compare) secondary.value = batch;
    else primary.value = batch;
  } catch (e) {
    error.value = e instanceof Error && !(e instanceof SyntaxError) ? e.message : t("文件格式错误");
  } finally {
    pending.value = false;
    input.value = "";
  }
}

function clear() {
  primary.value = [];
  secondary.value = [];
  error.value = "";
}
</script>

<template>
  <section class="receipt-check">
    <h2>{{ t("发布与版本对照") }}</h2>
    <p>{{ t("文件只在本机解析。构建制品、上游基线和已登记版本分开显示，不代表线上实际运行状态。") }}</p>
    <details>
      <summary>{{ t("支持哪些文件？") }}</summary>
      <ul>
        <li>{{ t("版本记录") }}：<code>ci-release-state.json</code>、<code>admin-enabled</code></li>
        <li>{{ t("构建制品") }}：<code>web-image.json</code>、<code>deployment-receipt.json</code></li>
        <li>{{ t("项目基线") }}：<code>upstream-base.json</code>、<code>upstream.lock.json</code></li>
        <li>{{ t("扩展材料清单") }}：<code>extensionDownloads.json</code></li>
      </ul>
    </details>
    <div class="receipt-inputs">
      <LocalPicker :title="t('本次记录')" :disabled="pending" @change="read($event,false)" />
      <LocalPicker :title="t('对照记录（可选）')" :disabled="pending" @change="read($event,true)" />
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="rows.length">
      <UiButton tone="ghost" :disabled="pending" @click="clear">{{ t("清除记录") }}</UiButton>
      <article v-for="row in rows" :key="row.key" class="receipt-row">
        <div>
          <strong>{{ t(row.title) }}</strong> · {{ t(row.kind) }}
          <b v-if="row.changed" class="flow-warn">{{ t("有变化") }}</b>
        </div>
        <div class="receipt-inputs">
          <div v-for="(item,index) in [row.a,row.b]" :key="index">
            <small>{{ t(index ? "对照记录" : "本次记录") }}</small>
            <template v-if="item">
              <strong v-if="item.version">{{ item.version }}</strong>
              <code v-if="item.revision">{{ item.revision }}</code>
              <p v-if="item.run">{{ t("构建运行号") }} #{{ item.run }}</p>
              <p v-if="item.previous">{{ t("上一版本") }} <code>{{ item.previous }}</code></p>
              <template v-if="item.files">
                <p v-for="(label,field) in materials" :key="field">{{ t(label) }} · <code>{{ item.files[field] }}</code></p>
              </template>
            </template>
            <span v-else>—</span>
          </div>
        </div>
      </article>
      <p v-if="rows.some(row => row.a?.files || row.b?.files)">{{ t("这里只核对扩展清单中的版本和路径；材料是否齐全及分发许可仍须在工具箱核实。") }}</p>
    </template>
  </section>
</template>
