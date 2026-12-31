<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { fetchCurrentUser } from "@/features/auth/api";
import type { UserPublic } from "@/features/auth/model";
import { apiPost, isAuthenticationError, publicApiGet } from "@/shared/api/client";
import { ensureUnifiedForProtectedRoute } from "@/features/auth/unified/session";
import UiButton from "@/shared/ui/Button.vue";

const route = useRoute();
const router = useRouter();

const user = ref<UserPublic | null>(null);
const loading = ref(true);
const submitting = ref(false);
// 校验结果仅适用于本次展示的请求，不能给同一路由后来的参数复用。
const originalPath = route.fullPath;
const verifiedPath = ref("");
const redirectVerified = computed(() => verifiedPath.value === route.fullPath);
watch(() => route.fullPath, () => {
  verifiedPath.value = "";
  user.value = null;
  error.value = "授权请求参数无效，请回到浏览器扩展重新发起登录。";
}, { flush: "sync" });
const error = ref("");

const clientId = computed(() => String(route.query.client_id || ""));
const redirectUri = computed(() => String(route.query.redirect_uri || ""));
const codeChallenge = computed(() => String(route.query.code_challenge || ""));
const codeChallengeMethod = computed(() => String(route.query.code_challenge_method || ""));
const state = computed(() => String(route.query.state || ""));

const paramsShapeValid = computed(
  () =>
    clientId.value === "parallellines-translate-ext" &&
    codeChallengeMethod.value === "S256" &&
    codeChallenge.value.length >= 43 &&
    Boolean(redirectUri.value) &&
    Boolean(state.value),
);

const publicName = computed(() => {
  if (!user.value) return "";
  return (user.value.display_name || user.value.username).trim();
});

onMounted(async () => {
  if (!paramsShapeValid.value) {
    error.value = "授权请求参数无效，请回到浏览器扩展重新发起登录。";
    loading.value = false;
    return;
  }
  try {
    const query = new URLSearchParams({
      client_id: clientId.value,
      redirect_uri: redirectUri.value,
    });
    // 回调白名单与账号无关；避免统一登录恢复期间误丢弃有效的公开校验结果。
    const check = await publicApiGet<{ valid: boolean }>(
      `/auth/extension-translate/check?${query.toString()}`,
    );
    if (!check.valid) {
      error.value = "授权请求参数无效，请回到浏览器扩展重新发起登录。";
      loading.value = false;
      return;
    }
    if (route.fullPath !== originalPath) return;
    verifiedPath.value = originalPath;
  } catch {
    error.value = "授权请求参数无效，请回到浏览器扩展重新发起登录。";
    loading.value = false;
    return;
  }

  try {
    // 与主站受保护路由一致，已有统一登录时先恢复当前会话。
    if (!await ensureUnifiedForProtectedRoute()) {
      await router.replace({ name: "auth", query: { redirect: originalPath } });
      return;
    }
    user.value = await fetchCurrentUser();
  } catch (cause) {
    if (isAuthenticationError(cause)) {
      await router.replace({ name: "auth", query: { redirect: originalPath } });
    } else {
      error.value = "授权未完成，请重新登录后再试。";
    }
    return;
  } finally {
    loading.value = false;
  }
});

async function approve(): Promise<void> {
  if (submitting.value || !paramsShapeValid.value || !redirectVerified.value || !user.value) return;
  submitting.value = true;
  error.value = "";
  try {
    const res = await apiPost<
      { code: string; redirect_url: string },
      {
        client_id: string;
        redirect_uri: string;
        code_challenge: string;
        code_challenge_method: string;
        state: string;
        expected_sub: string;
      }
    >("/auth/extension-translate/approve", {
      client_id: clientId.value,
      redirect_uri: redirectUri.value,
      code_challenge: codeChallenge.value,
      code_challenge_method: codeChallengeMethod.value,
      state: state.value,
      expected_sub: user.value.id,
    });
    if (redirectVerified.value) window.location.assign(res.redirect_url);
  } catch {
    error.value = "授权未完成，请重新登录后再试。";
    submitting.value = false;
  }
}

function cancel(): void {
  // 禁止向未经服务端白名单核验的回调地址跳转
  if (redirectVerified.value && redirectUri.value && state.value) {
    const url = new URL(redirectUri.value);
    url.searchParams.set("error", "access_denied");
    url.searchParams.set("state", state.value);
    window.location.assign(url.toString());
  } else {
    window.close();
  }
}
</script>

<template>
  <main class="ext-auth-page">
    <section class="ext-auth-card">
      <h1>授权平行线翻译扩展</h1>
      <p v-if="loading" class="ext-auth-muted">正在确认当前平行线登录状态…</p>
      <template v-else-if="error && !user">
        <p class="ext-auth-error" role="alert">{{ error }}</p>
      </template>
      <template v-else-if="user">
        <p class="ext-auth-muted">
          当前账号：<strong>{{ publicName }}</strong>
        </p>
        <ul class="ext-auth-scope">
          <li>仅允许划词翻译、单词查询与视频字幕翻译，不开放通用 AI 对话。</li>
          <li>项目提供的云翻译使用项目额度；使用平行线 AI 时，才按实际用量扣除本人 New API 额度。授权本身不扣费。</li>
          <li>使用独立短期令牌，可随时在扩展设置中退出并撤销授权。</li>
        </ul>
        <p v-if="error" class="ext-auth-error" role="alert">{{ error }}</p>
        <div class="ext-auth-actions">
          <UiButton tone="ghost" :disabled="submitting" @click="cancel">取消</UiButton>
          <UiButton tone="primary" :disabled="submitting" @click="approve">
            {{ submitting ? "正在授权…" : "确认授权" }}
          </UiButton>
        </div>
      </template>
    </section>
  </main>
</template>

<style scoped>
.ext-auth-page {
  min-height: 70vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.ext-auth-card {
  width: 100%;
  max-width: 440px;
  padding: 28px;
  border-radius: 16px;
  background: var(--bg-surface, #ffffff);
  border: 1px solid var(--border-subtle, #dfe6f1);
  box-shadow: 0 12px 32px rgba(22, 38, 63, 0.08);
}
.ext-auth-card h1 {
  margin: 0 0 12px;
  font-size: 20px;
}
.ext-auth-muted {
  color: var(--text-secondary, #566980);
  margin: 0 0 16px;
}
.ext-auth-scope {
  margin: 0 0 20px;
  padding-left: 18px;
  line-height: 1.7;
  color: var(--text-primary, #16263f);
}
.ext-auth-error {
  margin: 0 0 16px;
  color: #b42318;
  font-size: 13.5px;
}
.ext-auth-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
