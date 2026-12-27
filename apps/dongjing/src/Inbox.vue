<script setup lang="ts">
import { ref, onMounted } from "vue";
import { message, Modal } from "ant-design-vue";
import { apiGet, apiPost } from "@/shared/api/client";
import { uiText as t } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import { type Mail, sendForm, statusText, options, failure } from "@/features/dongjing/api";

const emit = defineEmits<{ refresh: [] }>();
const link = ref(""),
  note = ref(""),
  file = ref<File>(),
  list = ref<Mail[]>([]),
  busy = ref(false),
  error = ref(""),
  replace = ref(""),
  input = ref<HTMLInputElement>();
async function fetchMine() {
  try {
    list.value = await apiGet<Mail[]>("/dongjing/mine", options());
  } catch (e) {
    error.value = failure(e);
  }
}
onMounted(fetchMine);
/** 待补证不把其他条目的链接或文件带进来。 */
function edit(row?: Mail) {
  replace.value = row?.id ?? "";
  link.value = row?.source ?? "";
  note.value = row?.note ?? "";
  file.value = undefined;
  if (input.value) input.value.value = "";
}
async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const suffix = replace.value ? "?replace_id=" + replace.value : "";
    await sendForm("/dongjing/submit" + suffix, { source: link.value.trim(), note: note.value }, file.value);
    message.success(t("已送审，尚未公开"));
    edit();
    await fetchMine();
  } catch (e) {
    error.value = failure(e);
  } finally {
    busy.value = false;
  }
}
async function withdraw(id: string) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await apiPost("/dongjing/withdraw/" + id, {}, options());
    if (id === replace.value) edit();
    await fetchMine();
    emit("refresh");
  } catch (e) {
    error.value = failure(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <form class="dj-form" @submit.prevent="submit">
    <p>{{ t("有意思的是哪句回复？给一条原帖链接，或一张上下文完整的截图。") }}</p>
    <label>{{ t("原帖链接") }}<input v-model="link" type="url" maxlength="2048" placeholder="https://" /></label>
    <label
      >{{ t("脱敏截图")
      }}<input
        ref="input"
        type="file"
        accept="image/png,image/webp,image/jpeg"
        @change="file = ($event.target as HTMLInputElement).files?.[0]"
    /></label>
    <small>{{ t("静态 JPG、PNG、WebP，单张不超过 5 MB、2400 万像素。请遮住头像、昵称、联系方式与订单号。") }}</small>
    <label>{{ t("补充说明（选填）") }}<textarea v-model="note" :maxlength="1000" /></label>
    <p>{{ t("请只提交有权提供的材料。投稿仅供选材，公开展示前另行核对。") }}</p>
    <div class="dj-actions">
      <UiButton type="submit" :disabled="busy || (!replace && !file && !link.trim())">{{
        t(replace ? "提交补证" : "提交选题")
      }}</UiButton>
      <button v-if="replace" type="button" @click="edit()">{{ t("取消") }}</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </form>
  <h3>{{ t("我的投稿") }}</h3>
  <article v-for="m in list" :key="m.id" class="dj-line">
    <b>#{{ m.id }} · {{ t(statusText[m.status]) }}</b> {{ m.source || t("截图") }}
    <p>{{ m.note }}</p>
    <p v-if="m.reason">{{ m.reason }}</p>
    <button v-if="m.status === 'supplement'" @click="edit(m)">{{ t("补充材料") }}</button>
    <button
      v-if="m.status !== 'withdrawn'"
      :disabled="busy"
      @click="Modal.confirm({ title: t('撤回投稿并停止相关展示？'), onOk: () => withdraw(m.id) })"
    >
      {{ t("撤回") }}
    </button>
  </article>
</template>
