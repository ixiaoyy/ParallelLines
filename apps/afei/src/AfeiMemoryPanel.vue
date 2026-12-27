<script setup lang="ts">
import { onMounted, ref } from "vue";
import { apiDelete, apiGet, apiPut } from "@/shared/api/client";

interface PrivateMemory {
  nickname: string | null;
  note: string | null;
  updated_at: string | null;
  impression_summary: string | null;
}

const loading = ref(true);
const saving = ref(false);
const error = ref("");
const notice = ref("");
const nickname = ref("");
const note = ref("");
const impression = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const data = await apiGet<PrivateMemory>("/afei/me/memory");
    nickname.value = data.nickname ?? "";
    note.value = data.note ?? "";
    impression.value = data.impression_summary;
  } catch {
    error.value = "暂时无法读取你的私人记忆";
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = "";
  notice.value = "";
  try {
    const data = await apiPut<PrivateMemory, { nickname: string | null; note: string | null }>(
      "/afei/me/memory",
      { nickname: nickname.value || null, note: note.value || null },
    );
    nickname.value = data.nickname ?? "";
    note.value = data.note ?? "";
    impression.value = data.impression_summary;
    notice.value = "已保存，下次聊天阿废会记得。";
  } catch {
    error.value = "保存失败，请稍后再试";
  } finally {
    saving.value = false;
  }
}

async function clear() {
  saving.value = true;
  error.value = "";
  notice.value = "";
  try {
    const data = await apiDelete<PrivateMemory>("/afei/me/memory");
    nickname.value = "";
    note.value = "";
    impression.value = data.impression_summary;
    notice.value = "已清空你留下的称呼与备注。";
  } catch {
    error.value = "清空失败，请稍后再试";
  } finally {
    saving.value = false;
  }
}

onMounted(() => void load());
</script>

<template>
  <section class="memory-panel">
    <p class="privacy-note">仅你本人可见，可随时修改或清空，绝不会泄露给其他访客。</p>
    <p v-if="loading">正在翻看阿废记下的小本本…</p>
    <template v-else>
      <div v-if="impression" class="impression-box">
        <small>阿废眼里的你（基于真实参与记录）</small>
        <p>{{ impression }}</p>
      </div>
      <label class="field">
        <span>希望阿废怎么称呼你（最多 20 字）</span>
        <input v-model="nickname" maxlength="20" placeholder="比如：老陈、夜猫子" :disabled="saving">
      </label>
      <label class="field">
        <span>允许阿废记住的小备注（最多 120 字）</span>
        <textarea v-model="note" rows="3" maxlength="120" placeholder="比如：最近也在学写代码 / 家里也有一只橘猫" :disabled="saving" />
      </label>
      <p v-if="error" role="alert" class="err">{{ error }}</p>
      <p v-else-if="notice" class="ok">{{ notice }}</p>
      <div class="actions">
        <button class="plate" :disabled="saving" @click="save">{{ saving ? "保存中…" : "保存记忆" }}</button>
        <button class="plate danger" :disabled="saving" @click="clear">清空私人记忆</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.memory-panel { display: grid; gap: 12px; }
.privacy-note { margin: 0; font-size: 13px; color: #ffd881; }
.impression-box {
  padding: 10px 12px;
  background: #30274a;
  border-radius: 6px;
  border-left: 3px solid var(--mint, #a3efc4);
}
.impression-box small { display: block; color: var(--mint, #a3efc4); font-size: 12px; }
.impression-box p { margin: 6px 0 0; font-size: 13px; color: var(--paper, #fff0cd); }
.field { display: grid; gap: 6px; font-size: 13px; color: #cec4e5; }
.field input, .field textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid #9482bd;
  background: #1a152c;
  color: var(--paper, #fff0cd);
  font: inherit;
}
.actions { display: flex; gap: 10px; }
.actions button { flex: 1; }
.actions .danger { border-color: #ff8e8e; color: #ffd4d4; }
.err { color: #ffb298; margin: 0; font-size: 13px; }
.ok { color: var(--mint, #a3efc4); margin: 0; font-size: 13px; }
</style>
