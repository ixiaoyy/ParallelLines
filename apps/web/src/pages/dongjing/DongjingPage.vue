<script setup lang="ts">
import { apiSessionRevision } from "@/shared/api/client";
import Reader from "@/features/dongjing/Reader.vue";
import "@/features/dongjing/dongjing.scss";
</script>
<template>
  <!-- 登出、换号销毁所有私人对话框、票和本机预览。 -->
  <Reader :key="apiSessionRevision" />
</template>
