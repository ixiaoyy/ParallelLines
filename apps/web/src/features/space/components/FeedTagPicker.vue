<script setup lang="ts">
import { CloseOutlined, NumberOutlined } from "@ant-design/icons-vue";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";

import { uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import type { SpaceFeedScope } from "../model";

const props = defineProps<{ tag: string; scope: SpaceFeedScope; suggestions: string[] }>();
const emit = defineEmits<{ select: [tag: string] }>();
const route = useRoute();
const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const text = ref("");

// 只规范化手动输入，沿用动态保存时的井号、前后空白和 32 码点规则。中间空格与标点保持原样。
const tagName = computed(() => text.value.trim().replace(/^#+/, "").trim());
const tooLong = computed(() => Array.from(tagName.value).length > 32);
const canSubmit = computed(() => Boolean(tagName.value) && !tooLong.value);

/** 弹窗只用当前可见内容，不预读其他来源或联想词，关闭时丢弃未提交的输入。 */
async function openPicker() {
  text.value = props.tag;
  dialog.value?.showModal();
  await nextTick();
  input.value?.select();
}

/** 搜索框有文字时浏览器会先清空才向弹窗传递 Esc；正在输入法组词时仍交给输入法。 */
function dismissSearch(event: KeyboardEvent) {
  if (event.isComposing) return;
  event.preventDefault();
  dialog.value?.close();
}

/** 点建议或确认完整名称才查接口，同一个标签不重复导航。 */
function selectTag(value: string) {
  dialog.value?.close();
  if (value !== props.tag) emit("select", value);
}

// 浏览器后退切换了筛选或来源，不能再提交上一个页面的文本。
watch(() => route.fullPath, () => dialog.value?.close());
</script>

<template>
  <button
    type="button" class="feed-tag-trigger" :class="{ 'is-filtered': tag }"
    :aria-label="uiText('筛选动态标签')" :title="uiText('筛选动态标签')" aria-haspopup="dialog"
    @click="openPicker"
  >
    <NumberOutlined aria-hidden="true" />
    <span class="tag-label">{{ uiText('标签') }}</span>
  </button>
  <dialog
    ref="dialog" class="feed-tag-picker" aria-labelledby="feed-tag-heading"
    @close="text = ''" @click.self="dialog?.close()"
  >
    <form @submit.prevent="canSubmit && selectTag(tagName)">
      <header>
        <h2 id="feed-tag-heading">{{ uiText("按标签找动态") }}</h2>
        <button type="button" :aria-label="uiText('关闭')" @click="dialog?.close()">
          <CloseOutlined aria-hidden="true" />
        </button>
      </header>
      <div class="feed-tag-query">
        <label>
          <NumberOutlined aria-hidden="true" />
          <input
            ref="input" v-model="text" type="search" autocomplete="off" autofocus enterkeyhint="search"
            :aria-label="uiText('动态标签')" :aria-invalid="tooLong" :aria-describedby="tooLong ? 'feed-tag-length' : undefined"
            :placeholder="uiText('输入完整标签名')"
            @keydown.esc="dismissSearch"
          />
        </label>
        <UiButton type="submit" :disabled="!canSubmit">{{ uiText("查看动态") }}</UiButton>
      </div>
      <p v-if="tooLong" id="feed-tag-length" role="alert">{{ uiText('标签名不能超过 32 个字') }}</p>
      <section v-if="suggestions.length" class="tag-suggestions">
        <h3>{{ scope === 'following' ? uiText("关注动态中的标签") : uiText("当前动态中的标签") }}</h3>
        <button
          v-for="item in suggestions" :key="item" type="button"
          :aria-pressed="item === tag" @click="selectTag(item)"
        >#{{ item }}</button>
      </section>
    </form>
  </dialog>
</template>

<style scoped lang="scss" src="./FeedTagPicker.scss"></style>
