<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { onBeforeUnmount, onMounted } from "vue";
import { useRoute } from "vue-router";

import { watchStatusFrame } from "@/features/auth/unified/statusFrame";

const route = useRoute();
let cleanup = () => {};
onMounted(() => { cleanup = watchStatusFrame(route.query.client, route.query.request_id); });
onBeforeUnmount(() => cleanup());
</script>

<template><span hidden aria-hidden="true">{{ uiText("主站登录状态同步") }}</span></template>
