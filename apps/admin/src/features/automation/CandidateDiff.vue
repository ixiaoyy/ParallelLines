<script setup lang="ts">
import { computed } from "vue";
import { uiText as t, type ApiSchema } from "@management";
import { fieldLabels, licenseStates, originStates } from "./workflows";
import { publicLink } from "./selection";

const props = defineProps<{ row: ApiSchema<"CandidatePreview"> }>();
const fields: Record<string, string> = { ...fieldLabels, slug: "固定标识", upload_id: "上传编号", permission: "站内许可",
  kind: "类型", count: "条目数", updated_at: "更新时间", topic_id: "主题编号",
  license_file: "许可证文件", file_revision: "文件版本标识" };
const labels: Record<string, string> = { unverified: "未核实", visible: "显示", hidden: "隐藏", uploaded: "上传图片",
  manifest: "核对静态映射", check_link: "需核对链接", external: "外部", internal: "站内", builtin: "内置",
  stale: "旧缓存", fresh: "有效缓存", unavailable: "暂无快照", ...originStates, ...licenseStates,
  priority: "首选", alternative: "替补", hold: "暂缓", reject: "淘汰", unreviewed: "未复核" };
const keys = computed(() => Array.from(new Set([...Object.keys(props.row.before_data ?? {}), ...Object.keys(props.row.after_data)])));
function display(field: string, value: string | undefined) {
  if (value === undefined) return "—";
  if (value === "") return t("未填写");
  if (["state", "permission", "kind"].includes(field) && Object.hasOwn(labels, value)) return t(labels[value]);
  return value;
}
</script>

<template>
  <div class="candidate-diff">
    <div class="diff-head"><strong>{{ t("字段") }}</strong><strong>{{ t("上次已通过") }}</strong><strong>{{ t("本次") }}</strong></div>
    <div v-for="key in keys" :key="key" :class="{ changed: row.before_data && row.before_data[key] !== row.after_data[key] }">
      <strong>{{ t(fields[key] || key) }}</strong>
      <span>{{ display(key, row.before_data?.[key]) }}</span>
      <a v-if="key === 'url' && publicLink(row.after_data[key])" :href="row.after_data[key]" target="_blank" rel="noreferrer">{{ row.after_data[key] }} ↗</a>
      <span v-else>{{ display(key, row.after_data[key]) }}</span>
    </div>
  </div>
</template>
