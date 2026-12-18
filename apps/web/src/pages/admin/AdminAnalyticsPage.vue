<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { computed } from "vue";

import AdminAccessState from "@/features/admin/components/AdminAccessState.vue";
import { UMAMI_ANALYTICS_ENABLED, UMAMI_ANALYTICS_URL } from "@/features/analytics/umami";
import { isAdmin } from "@/features/auth/permissions";
import { useCurrentUser } from "@/features/auth/queries";
import UiButton from "@/shared/ui/Button.vue";

const currentUserQuery = useCurrentUser();
const canAccessAdmin = computed(() => isAdmin(currentUserQuery.data.value));
</script>

<template>
  <AdminAccessState v-if="currentUserQuery.isLoading.value" kind="loading" />
  <AdminAccessState v-else-if="currentUserQuery.isError.value" kind="error">
    <template #actions>
      <UiButton tone="subtle" @click="currentUserQuery.refetch()">{{ uiText("重新检查") }}</UiButton>
    </template>
  </AdminAccessState>
  <AdminAccessState
    v-else-if="!currentUserQuery.data.value"
    kind="login"
    :action-to="{ path: '/auth', query: { redirect: '/admin/analytics' } }"
    action-label="前往登录"
  />
  <AdminAccessState v-else-if="!canAccessAdmin" kind="forbidden" />
  <section v-else aria-labelledby="analytics-heading">
    <h1 id="analytics-heading">{{ uiText("访问统计") }}</h1>
    <p>{{ uiText("工作台、圈子、游戏、工具、AI Chat 和多人聊天室统一统计。") }}</p>
    <a v-if="UMAMI_ANALYTICS_ENABLED" :href="UMAMI_ANALYTICS_URL" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">
      {{ uiText("打开 Umami") }} ↗
    </a>
    <p v-else role="status">{{ uiText("新访问统计尚未启用。") }}</p>
  </section>
</template>
