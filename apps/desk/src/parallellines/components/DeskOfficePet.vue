<template>
  <section class="office-pet" aria-label="打工小人" @contextmenu.stop>
    <div class="office-pet-card">
      <div class="office-pet-head">
        <strong>打工小人</strong>
        <button type="button" aria-label="隐藏桌宠" title="隐藏桌宠" @click="$emit('hide')">×</button>
      </div>
      <div ref="mount" class="office-pet-mount" :aria-busy="loading" />
      <p v-if="failed" role="status">桌宠暂时加载不了，请关闭后重开。</p>
      <template v-else>
        <p>它偶尔会溜号，拎回来就接着打字。</p>
        <div class="office-pet-actions">
          <button type="button" :disabled="loading" @click="controller?.wanderOut(true)">放个风</button>
          <button type="button" :disabled="loading" @click="controller?.returnToDesk()">叫它回来</button>
        </div>
      </template>
    </div>
  </section>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { findOfficePetHideout } from './officePetHideout.mjs'

defineEmits<{ (event: 'hide'): void }>()
const mount = ref<HTMLElement>()
const loading = ref(true)
const failed = ref(false)
let disposed = false
let controller: { destroy(): void; wanderOut(preferHideout?: boolean): void; returnToDesk(): void } | undefined

onMounted(async () => {
  try {
    const { default: DeskSprite } = await import('../vendor/desksprite/engine.js')
    if (disposed || !mount.value) return
    controller = DeskSprite.start({
      mount: mount.value,
      skin: 'blue-boy',
      status: 'working',
      desk: true,
      roam: true,
      clock: false,
      lunch: false,
      findHideout: findOfficePetHideout,
      messages: { working: '', done: '', error: '', seat: '咳，接着干活。' }
    })
  } catch {
    if (!disposed) failed.value = true
  } finally {
    if (!disposed) loading.value = false
  }
})

onBeforeUnmount(() => {
  disposed = true
  controller?.destroy()
})
</script>

<style scoped>
.office-pet {
  position: relative;
  z-index: 6;
  pointer-events: none;
  display: flex;
  justify-content: flex-end;
  padding: 58px 16px 4px;
}
.office-pet-card {
  pointer-events: auto;
  box-sizing: border-box;
  width: min(100%, 248px);
  padding: 9px;
  border-radius: 16px;
  background: #141e2d;
  color: #f5f7fb;
  border: 1px solid #334158;
}
.office-pet-head, .office-pet-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.office-pet-head { margin: 0 2px 6px; font-size: 14px; }
.office-pet-mount:empty { aspect-ratio: 3 / 2; }
.office-pet-mount :deep(.desksprite-desk) {
  display: block;
  box-shadow: none;
  padding: 3px;
}
.office-pet-card p { margin: 8px 2px; font-size: 12px; line-height: 1.4; color: #cbd6e6; }
.office-pet button {
  padding: 4px 7px;
  border: 0;
  border-radius: 7px;
  background: #26354b;
  color: inherit;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  min-height: 30px;
}
.office-pet-head button { min-width: 30px; font-size: 18px; line-height: 1; }
.office-pet button:hover { background: #364762; }
.office-pet button:focus-visible { outline: 2px solid #8bc8ff; outline-offset: 2px; }
.office-pet button:disabled { opacity: 0.5; cursor: default; }
@media (max-width: 640px) {
  .office-pet { padding-inline: 10px; }
  .office-pet button { min-height: 36px; }
}
</style>
