<script setup lang="ts">
import { computed } from "vue";
import { uiText as t } from "@management";
import { licenseStates, originStates, type Source } from "./workflows";

const props = defineProps<{ source: Source; data: Record<string, string> }>();
const label = computed(() => {
  const states: Record<string, string> | null = props.source === "game_origins" ? originStates :
    props.source === "project_licenses" ? licenseStates : null;
  if (!states || !Object.hasOwn(states, props.data.state)) return "";
  return [props.data.http_status, t(states[props.data.state]), props.data.spdx].filter(Boolean).join(" · ");
});
</script>

<template>
  <span v-if="label" class="inspection-result" :class="{ attention: !['responded','license_identified'].includes(data.state) }">{{ label }}</span>
</template>

<style scoped>
.inspection-result {
  display: inline-block; vertical-align: middle; font-weight: 600; color: #176857;
  background: #e4f7f1; border-radius: 6px; font-size: 12px; padding: 3px 9px; margin-left: 10px;
}
.inspection-result.attention { background: #fff4de; color: #92530c; }
@media (max-width: 680px) {
  .inspection-result { display: block; width: fit-content; margin: 4px 0; }
}
</style>
