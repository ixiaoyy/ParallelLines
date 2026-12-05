<script setup lang="ts">
import { computed, defineAsyncComponent } from "vue";
import { useRoute } from "vue-router";
const route=useRoute();
const modern=computed(()=>/^#t\/[a-f0-9]{32}$/.test(route.hash));
const legacy=defineAsyncComponent(()=>import("./WishTreePage.vue"));
</script>
<template>
  <!-- 新邀请直接载入礼盒场景，不先构建旧树；既有裸片段链接仍使用原共享页。 -->
  <iframe v-if="modern" :key="route.hash" class="wish-tree-experience" title="共同装扮圣诞树"
    :src="'/games/wish-tree/index.html'+route.hash" allow="autoplay; camera; clipboard-write; web-share"
    referrerpolicy="no-referrer"/>
  <legacy v-else />
</template>
<style scoped>
.wish-tree-experience {position:fixed;inset:0;width:100%;height:100%;border:0;z-index:100;background:#050810;}
</style>
