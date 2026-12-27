<script setup lang="ts">
import { ref } from "vue";
import { compress, personas, writePersona, type Persona } from "./album";
import type { Work } from "./plays";

const props = defineProps<{ owner: string; mode: string; work?: Work; disabled?: boolean }>();
const chosen = defineModel<Persona>();
const list = ref<Persona[]>([]);
const expanded = ref(false);
const editing = ref<Persona>();
const name = ref("");
const busy = ref(false);
const more = ref(false);
const error = ref("");
const saved = ref("");

/** 从本机按需读取本玩法形象；翻页不改变已选对象。 */
async function load(append = false) {
  busy.value = true;
  error.value = "";
  try {
    const rows = await personas(props.owner, props.mode, append ? list.value.at(-1)?.id : "");
    more.value = rows.length > 6;
    list.value = [...(append ? list.value : []), ...rows.slice(0, 6)];
    expanded.value = true;
  } catch {
    error.value = "无法读取本机形象，请检查浏览器存储权限。";
  } finally {
    busy.value = false;
  }
}

/** 只压缩本人成片，形象名和本机编号不发送给模型。 */
async function store() {
  const label = name.value.trim();
  if (!label || busy.value) return;
  error.value = "";
  busy.value = true;
  try {
    const item = editing.value;
    if (item) {
      const updated = { ...item, name: label };
      await writePersona(props.owner, props.mode, item.id, updated);
      list.value = list.value.map(row => row.id === item.id ? updated : row);
      if (chosen.value?.id === item.id) chosen.value = updated;
      editing.value = undefined;
    } else if (props.work) {
      const file = await (await fetch(props.work.image)).blob();
      const image = await compress(file, 640, undefined, 64);
      const id = crypto.randomUUID();
      await writePersona(props.owner, props.mode, id, { id, name: label, image });
      saved.value = label;
      expanded.value = false;
    }
    name.value = "";
  } catch {
    error.value = "形象未保存，请检查本机存储空间或换一张作品。";
  } finally {
    busy.value = false;
  }
}

/** 删除当前形象时同时取消选择，不影响图鉴原作。 */
async function discard(item: Persona) {
  if (!window.confirm("删除本机形象「" + item.name + "」？图鉴作品会保留。")) return;
  busy.value = true;
  error.value = "";
  try {
    await writePersona(props.owner, props.mode, item.id, null);
    if (chosen.value?.id === item.id) chosen.value = undefined;
    list.value = list.value.filter(row => row.id !== item.id);
  } catch {
    error.value = "删除失败，请重试。";
  } finally {
    busy.value = false;
  }
}

/** 收起列表时保留选择，放弃未保存的名称修改。 */
function collapse() {
  expanded.value = false;
  editing.value = undefined;
  name.value = error.value = "";
}
</script>

<template>
  <fieldset class="persona" :disabled="busy || disabled">
    <template v-if="work">
      <small v-if="saved" role="status">已在本机保存形象「{{ saved }}」</small>
      <button v-else-if="!expanded" class="life-secondary" @click="expanded = true">设为专属形象</button>
    </template>
    <template v-else>
      <button class="picker" :aria-expanded="expanded" @click="expanded ? collapse() : load()">
        <img v-if="chosen" :src="chosen.image" alt="" />
        <span>{{ chosen?.name || "自由探索" }}</span>
        <b>{{ expanded ? "收起" : chosen ? "更换形象" : "选择专属形象" }}</b>
      </button>
      <template v-if="expanded && !editing">
        <button v-if="chosen" @click="chosen = undefined; collapse()">切换到自由探索</button>
        <small v-if="!list.length && !more">还没有专属形象。先自由生成一张，再从作品页保存。</small>
        <div v-else class="choices">
          <div v-for="item in list" :key="item.id" class="row">
            <button :aria-pressed="chosen?.id === item.id" @click="chosen = item; collapse()">
              <img :src="item.image" alt="" /><span>{{ item.name }}</span>
            </button>
            <button @click="editing = item; name = item.name">改名</button>
            <button @click="discard(item)">删除</button>
          </div>
          <button v-if="more" @click="load(true)">查看更多</button>
        </div>
      </template>
    </template>
    <form v-if="expanded && (work || editing)" @submit.prevent="store">
      <input v-model="name" maxlength="24" aria-label="形象名称" placeholder="形象名称，最多 24 字" />
      <button type="button" @click="collapse">取消</button>
      <button class="save" type="submit" :disabled="!name.trim()">保存</button>
    </form>
    <small v-if="expanded">仅保存在当前浏览器，按账号和玩法区分。删除作品不会删除形象。</small>
    <small v-if="error" role="alert">{{ error }}</small>
  </fieldset>
</template>

<style scoped lang="scss">
.life-studio fieldset.persona { gap: 8px; font-size: 14px; }
.picker, .row, form { display: flex; align-items: center; gap: 10px; min-width: 0; }
.picker, input { border: 1px solid #dce4ef; border-radius: 12px; padding: 8px 12px; min-height: 42px; }
input, .row button:first-child, span { flex: 1; min-width: 0; text-align: left; }
input { font-size: 16px; color: inherit; }
span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
img { width: 36px; height: 36px; border-radius: 9px; object-fit: cover; }
b, .life .save, [aria-pressed=true] span { color: #196dbd; font-weight: 600; }
.choices { max-height: 212px; overflow: auto; }
.row { padding: 5px 0; border-bottom: 1px solid #eef1f5; }
.row button, form button { min-height: 36px; }
</style>