<template>
  <div class="proof-strip">
    <button v-for="(photo,i) in photos.slice(0,3)" :key="i" type="button" class="proof-tile"
      :aria-label="'预览第 '+(i+1)+' 张'" @click="change(i)">
      <img :src="photo.url" loading="lazy" decoding="async" alt="">
      <span v-if="photos.length>1">{{ i+1 }}</span>
    </button>
    <button v-if="photos.length>3" class="proof-tile" type="button" aria-label="查看更多图片" @click="change(3)">+{{ photos.length-3 }}</button>
  </div>
  <Teleport to="body">
    <dialog v-if="item" ref="modal" class="proof-view" aria-label="图片对照" @close="change(-1)"
      @click.self="modal?.close()" @keydown.stop @pointerdown.stop
      @keydown.left.prevent="index>0 && change(index-1)" @keydown.right.prevent="index+1<photos.length && change(index+1)">
      <div class="proof-bar">
        <div class="proof-title">
          <b>{{ raw?item.original.name:item.file.name }}</b>
          <small>{{ raw?'原图':item.width+' × '+item.height+' px' }} · {{ ((raw?item.original:item.file).size/1000).toLocaleString('en-US') }} KB</small>
        </div>
        <button type="button" :aria-pressed="raw" @click="raw=!raw">{{ raw?'看成品':'看原图' }}</button>
        <button type="button" class="proof-icon" aria-label="关闭预览" @click="modal?.close()">×</button>
      </div>
      <div class="proof-stage" :style="{aspectRatio:item.width+'/'+item.height}"><img :src="url" :alt="raw?'原图':'成品'"></div>
      <div class="proof-bar">
        <template v-if="photos.length>1">
          <button type="button" class="proof-icon" aria-label="上一张" :disabled="!index" @click="change(index-1)">‹</button>
          <span aria-live="polite">{{ index+1 }} / {{ photos.length }}</span>
          <button type="button" class="proof-icon" aria-label="下一张" :disabled="index+1===photos.length" @click="change(index+1)">›</button>
        </template>
        <a :href="item.url" :download="item.file.name" @click="allowDownload">下载这张成品</a>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PhotoLink } from './fileVersions'

const props=defineProps<{photos:PhotoLink[]; owned:()=>boolean}>()
const index=ref(-1), raw=ref(false), url=ref<string>()
const item=computed(()=>props.photos[index.value])
const modal=ref<HTMLDialogElement>()

function change(i:number) {
  raw.value=false
  index.value=i<0 || props.owned() ? i : -1
}

/** 打开对照时才创建原图地址。退出、换图和账号变化时释放，不动整批成品的有效期。 */
watch([item,raw],([photo,showOriginal],_,dispose)=>{
  if (!photo || !props.owned()) return
  if (!modal.value?.open) modal.value?.showModal()
  const source=showOriginal ? URL.createObjectURL(photo.original) : photo.url
  url.value=source
  if (showOriginal) dispose(()=>URL.revokeObjectURL(source))
},{flush:'post'})

/** 点击下载再检查对话归属，避免账号切换事件尚未到达。 */
function allowDownload(event:MouseEvent) {
  if (!props.owned()) event.preventDefault()
}
</script>

<style scoped>
.proof-strip {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:10px 0 8px; width:min(365px,100%);
}
.proof-strip .proof-tile {
  position:relative; width:min(80px, calc((100% - 24px)/4)); aspect-ratio:1;
  padding:0; border:1px solid #8395af44; border-radius:10px; overflow:hidden;
  background:#829ab11c; color:inherit; font:600 14px/1.5 system-ui,sans-serif; cursor:zoom-in;
}
.proof-tile:only-child { width:min(196px,100%); aspect-ratio: 3/2; }
.proof-tile img { width:100%; height:100%; display:block; object-fit:contain; }
.proof-tile span { position:absolute; bottom:4px; left:4px; padding:1px 6px;
  color:white; background:#101d32c7; border-radius:5px; font-size:12px; }
.proof-strip .proof-tile:hover { border-color:#3978e5; }
.proof-view {
  color-scheme:light; box-sizing:border-box; width:min(820px,96vw);
  max-width:96vw; max-height:94dvh; border:none; border-radius:16px; margin:auto;
  padding:0; background:#fff; color:#1c2a41; box-shadow:0 14px 70px #08132552;
  font:14px/1.5 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
}
.proof-view::backdrop { background:#071427ab; }
.proof-view .proof-bar { display:flex; align-items:center; gap:8px; padding:12px 16px; }
.proof-view .proof-title { flex:1; min-width:0; text-align:left; }
.proof-title b { display:block; font-size:15px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.proof-title small { font-size:13px; color:#566a83; }
.proof-view .proof-stage {
  position:relative; width:100%; min-height:min(38dvh,200px); max-height:min(58dvh,600px); background:#edf1f6;
  background-image:repeating-conic-gradient(#f9fafc 0 25%,transparent 0 50%); background-size:22px 22px;
}
.proof-view .proof-stage img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
.proof-view .proof-bar button,.proof-view .proof-bar a {
  box-sizing:border-box; min-width:40px; min-height:40px; padding:0 11px; border:none;
  display:inline-flex; align-items:center; justify-content:center; border-radius:9px;
  color:#264568; background:#eef3f9; font:inherit; text-decoration:none; cursor:pointer;
}
.proof-view .proof-bar .proof-icon { font-size:22px; padding:0; }
.proof-view .proof-bar button:disabled { opacity:.38; cursor:default; }
.proof-view .proof-bar a { margin-left:auto; background:#245ed6; color:white; }
.proof-view .proof-bar button:not(:disabled):hover { background:#dde8f7; }
.proof-view .proof-bar :focus-visible,.proof-strip :focus-visible { outline:2px solid #3179f3; outline-offset:2px; }
@media(max-width:460px) {
  .proof-view .proof-bar { padding:10px; gap:5px; }
  .proof-view .proof-bar button,.proof-view .proof-bar a { padding:0 8px; }
}
</style>
