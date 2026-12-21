<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { BulbOutlined } from "@ant-design/icons-vue";
import { ApiError, apiGet, apiPost, queryKeys, uiText as t, UiButton, type ApiSchema } from "@management";
import { base, sources, stepLabels, useSources, type Definition } from "./workflows";

const props = defineProps<{ mode: "draft" | "failure" | "impact"; initial?: string }>();
const emit = defineEmits<{ apply: [definition: Definition] }>();
const catalog = useSources();
const opened = ref(false);
const text = ref(props.initial ?? "");
const answer = ref<ApiSchema<"AutomationAssistantOutput">>();
const error = ref("");
const busy = ref(false);
const accepted = ref(false);
const title = computed(() => t({ draft: "AI 起草", failure: "分析失败原因", impact: "分析更新影响" }[props.mode]));
const model = useQuery({
  queryKey: queryKeys.automationModel,
  queryFn: ({ signal }) => apiGet<string>(base + "/assistant/model", { signal }),
  enabled: computed(() => opened.value && !!catalog.data.value?.assistant_enabled),
  staleTime: 0, retry: false, gcTime: 0,
});

watch([text, model.data], () => { answer.value = undefined; accepted.value = false; error.value = ""; });
watch(() => props.initial, value => { text.value = value ?? ""; opened.value = false; answer.value = undefined; });

/** 仅在明确勾选后提交屏幕上的文字。失败后再次调用必须重新确认，禁止隐式重试。 */
async function submit() {
  if (!model.data.value || busy.value || !text.value.trim() || !accepted.value) return;
  const body: ApiSchema<"AutomationAssistantInput"> = {
    mode: props.mode, request_id: crypto.randomUUID().replaceAll("-", ""), text: text.value.trim(),
    confirmed: true, model: model.data.value,
  };
  answer.value = undefined;
  error.value = "";
  busy.value = true;
  accepted.value = false;
  try {
    answer.value = await apiPost<ApiSchema<"AutomationAssistantOutput">, typeof body>(base + "/assistant", body);
  } catch (cause) {
    error.value = cause instanceof ApiError ? t(cause.message) : t("请求结果未确认，请核对账户用量，未自动重试。");
    if (cause instanceof ApiError && cause.code === "admin_model_changed") void model.refetch();
  } finally {
    busy.value = false;
  }
}

function apply() {
  if (!answer.value?.definition) return;
  emit("apply", answer.value.definition);
  opened.value = false;
}
</script>

<template>
  <section v-if="catalog.data.value?.assistant_enabled" class="automation-assistant">
    <button type="button" class="assistant-toggle" :aria-expanded="opened" :disabled="busy" @click="opened = !opened">
      <BulbOutlined aria-hidden="true" /> {{ title }}
    </button>
    <div v-if="opened" class="assistant-body">
      <label>{{ t("发送给模型的文字") }}
        <textarea v-model="text" rows="3" maxlength="1200" :disabled="busy"
          :placeholder="t('例如：每天九点查看圈子发布回执，只保留失败任务。')" />
      </label>
      <p v-if="model.isFetching.value" role="status">{{ t("正在确认模型…") }}</p>
      <div v-else-if="model.isError.value" role="alert">
        {{ t("无法确认模型，不会发起生成。") }}
        <UiButton tone="subtle" @click="model.refetch()">{{ t("重试") }}</UiButton>
      </div>
      <template v-else-if="model.data.value">
        <label class="assistant-confirm">
          <input v-model="accepted" type="checkbox" :disabled="busy" />
          <span>{{ t("确认仅发送上方文字和固定规则给 {model}，使用当前账号额度，可能产生费用。", { model: model.data.value }) }}</span>
        </label>
        <UiButton :disabled="!text.trim() || !accepted || busy" @click="submit">{{ t(busy ? "正在生成…" : "生成建议") }}</UiButton>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
      <template v-if="answer">
        <p class="advice" role="status">{{ answer.explanation }}</p>
        <template v-if="answer.definition">
          <strong>{{ answer.definition.name }} · {{ t(sources[answer.definition.source].title) }} · {{ answer.definition.daily_at ?? t("手动执行") }}</strong>
          <p>{{ answer.definition.nodes.map(node => t(stepLabels[node.kind])).join(' → ') }}</p>
          <UiButton tone="subtle" @click="apply">{{ t("填入画布，不保存") }}</UiButton>
        </template>
      </template>
    </div>
  </section>
</template>

<style scoped lang="scss">
.automation-assistant {
  margin: 0 0 1rem;
  min-width: 0;
  .assistant-toggle {
    border: 0;
    background: transparent;
    font-weight: 650;
    color: var(--text);
    min-height: 44px;
    cursor: pointer;
  }
  .assistant-body {
    display: grid; gap: .9rem; justify-items: start;
    padding: 1rem; border: 1px solid var(--border); border-radius: 10px;
    background: var(--bg-app);
    label { display: grid; gap: .5rem; width: 100%; }
    textarea { min-width: 0; width: 100%; padding: .6rem; resize: vertical; border: 1px solid var(--border); border-radius: .5rem; }
    .assistant-confirm { display: flex; align-items: baseline; font-weight: 400; color: var(--text); }
    .advice { white-space: pre-wrap; color: var(--title); }
    [role="alert"] { color: #b63838; }
  }
}
</style>
