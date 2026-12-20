<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { computed } from "vue";

import AdminAccessState from "@/features/admin/components/AdminAccessState.vue";
import AdminAnalyticsReport from "@/features/analytics/AdminAnalyticsReport.vue";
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
  <AdminAnalyticsReport
    v-else
    :key="currentUserQuery.data.value.id"
    :admin-id="currentUserQuery.data.value.id"
  />
</template>
