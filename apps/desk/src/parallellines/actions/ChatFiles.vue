<template>
  <div class="files" :class="{ attached: !draft }">
    <div v-for="(item, index) in list" :key="item.key" class="item">
      <img v-if="item.preview" :src="item.preview" alt="" loading="lazy"
        @error="item.preview = ''">
      <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h5" /></svg>
      <WebClip v-if="item.web" :file="files[index]" :label="item.web"/>
      <span v-else :title="item.name">{{ item.name }}</span>
      <template v-if="draft && movable && list.length>1">
        <button type="button" :disabled="!index" :aria-label="'上移 '+item.name" @click="emit('move',index,-1)">↑</button>
        <button type="button" :disabled="index===list.length-1" :aria-label="'下移 '+item.name" @click="emit('move',index,1)">↓</button>
      </template>
      <button v-if="draft" type="button" :aria-label="'移除 ' + item.name" @click="emit('remove', index)">×</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { sourceName } from './folderSource'
import {webLabel} from './webCapture'
import WebClip from './WebClip.vue'

const props = defineProps<{ files: File[]; draft?: boolean; movable?: boolean }>()
const emit = defineEmits<{ (event: 'remove', index: number): void; (event:'move',index:number,delta:number):void }>()
const list = ref<{ name:string; preview:string; web?:string; key:string }[]>([])

/** 缩略图只取当前对话里的小图，失败时仍显示文件名。删除附件、换号和卸载均回收临时预览。 */
watch(() => props.files, (files, _, cleanup) => {
  const urls: string[] = []
  list.value = files.map((file,index) => {
    let preview = ''
    if (urls.length < 6 && file.size <= 2 * 1024 * 1024 && /^image\/(png|jpeg|webp)$/.test(file.type)) {
      preview = URL.createObjectURL(file)
      urls.push(preview)
    }
    const web=webLabel(file)
    return { name:sourceName(file),preview,web,key:web||String(index) }
  })
  cleanup(() => urls.forEach(url => URL.revokeObjectURL(url)))
}, { immediate: true })
</script>

<style scoped>
.files { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0; }
.attached { justify-content: flex-end; }
.item { display: flex; align-items: center; min-width: 0; max-width: 100%; gap: 9px; padding: 6px 12px 6px 7px; border: 1px solid #e2e6ed; border-radius: 12px; color: #293749; background: #fff; }
img { display: block; width: 43px; height: 41px; border-radius: 7px; object-fit: cover; object-position: top left; background: #f0f3f7; }
svg { width: 24px; height: 24px; color: #537197; fill: none; stroke: currentColor; stroke-linejoin: round; stroke-width: 1.5; flex: none; }
span { font-size: 13px; font-weight: 500; max-width: 176px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
button { padding: 0; border: none; cursor: pointer; font-size: 18px; color: #516176; background: none; width: 27px; height: 30px; }
@media (max-width:520px) {
  .item { gap: 6px; padding: 5px 8px 5px 5px; }
  img { width: 31px; height: 32px; }
  span { max-width: 128px; }
}
</style>
