<script setup lang="ts">
import {
  CameraFilled, FormOutlined, MailOutlined, RightOutlined, SettingOutlined,
} from "@ant-design/icons-vue";

import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import { builtinTrustLabel, type UserProfile } from "@/features/users/model";
import { resolveApiAssetUrl } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import UiAvatar from "@/shared/ui/Avatar.vue";

defineProps<{
  profile: UserProfile;
  name: string;
  role: string;
  status: string;
  stats: { label: string; value: number }[];
  progress: number;
  uploading: boolean;
  uploadStatus: string;
  operatorNote?: string;
  showShortcuts: boolean;
}>();
defineEmits<{ upload: [event: Event] }>();

const shortcuts = [
  { name: "account-profile", label: "编辑资料", icon: FormOutlined },
  { name: "account-settings", label: "账号设置", icon: SettingOutlined },
  { name: "account-preferences", label: "邮件偏好", icon: MailOutlined },
];
</script>

<template>
  <section class="account-overview" aria-labelledby="account-name">
    <div class="identity">
      <label class="photo" :title="uiText('更换头像')">
        <UiAvatar :name="profile.username" :src="resolveApiAssetUrl(profile.avatar_url)" size="lg" />
        <span class="camera"><CameraFilled aria-hidden="true" /></span>
        <input
          type="file"
          :disabled="uploading"
          :aria-label="uiText('更换头像')"
          accept="image/png,image/jpeg,image/gif,image/webp"
          @change="$emit('upload', $event)"
        />
      </label>
      <div class="profile-copy">
        <div class="name-line">
          <h1 id="account-name">{{ name }}</h1>
          <span class="role">{{ uiText(role) }}</span>
          <OperatorIdentityBadge :is-persona="profile.is_persona" :kind="profile.persona_kind" />
        </div>
        <p class="handle">@{{ profile.username }}</p>
      </div>
      <span class="status" :class="{ active: profile.status === 'active' }">{{ uiText(status) }}</span>
    </div>
    <p v-if="uploading || uploadStatus" class="note" role="status">{{ uiText(uploading ? "上传中…" : uploadStatus) }}</p>
    <p v-if="profile.bio?.trim()" class="note">{{ profile.bio.trim() }}</p>
    <p v-if="operatorNote" class="note">{{ uiText(operatorNote) }}</p>
    <div v-if="profile.website_url || profile.location" class="info">
      <a v-if="profile.website_url" :href="profile.website_url" target="_blank" rel="noopener noreferrer">
        {{ profile.website_url }}
      </a>
      <span v-if="profile.location">{{ profile.location }}</span>
    </div>

    <template v-if="showShortcuts">
      <dl class="stats" :aria-label="uiText('用户内容统计')">
        <div v-for="stat in stats" :key="stat.label">
          <dt>{{ uiText(stat.label) }}</dt>
          <dd>{{ stat.value }}</dd>
        </div>
      </dl>
      <div class="level" :aria-label="uiText('账号身份信息')">
        <div class="level-copy">
          <strong>{{ uiText("等级") }} {{ profile.level }}</strong>
          <span>{{ uiText("信任") }} {{ profile.trust_level }} · {{ builtinTrustLabel(profile.trust_level_label) }}</span>
          <span class="experience">{{ profile.experience_total }} {{ uiText("经验 /") }} {{ progress }}%</span>
        </div>
        <div class="level-track" aria-hidden="true"><span :style="{ width: progress + '%' }"></span></div>
      </div>
    </template>
  </section>

  <nav v-if="showShortcuts" class="shortcuts" :aria-label="uiText('个人中心快捷操作')">
    <RouterLink v-for="item in shortcuts" :key="item.name" :to="{ name: item.name }">
      <component :is="item.icon" class="shortcut-icon" aria-hidden="true" />
      <span>{{ uiText(item.label) }}</span>
      <RightOutlined class="chevron" aria-hidden="true" />
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
.account-overview, .shortcuts {
  min-width: 0;
  background: var(--bg-surface);
  border-radius: var(--radius-card);
  box-shadow: 0 2px 10px rgba(var(--shadow-rgb), 0.045);
  border: 1px solid rgba(var(--shadow-rgb), 0.07);
}

.account-overview {
  padding: 20px 18px 18px;
  overflow-wrap: anywhere;
  background: linear-gradient(150deg, rgba(var(--primary-rgb), 0.075), transparent 55%), var(--bg-surface);
}

.identity {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
}

.photo {
  position: relative;
  display: block;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  &:focus-within { outline: 2px solid var(--focus-ring); outline-offset: 3px; }
  :deep(.avatar--lg) {
    z-index: 0;
    pointer-events: none;
    width: 100%;
    height: 100%;
    border: none;
    box-shadow: none;
    font-size: 25px;
  }
  input {
    position: absolute;
    z-index: 2;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
}

.camera {
  position: absolute;
  z-index: 1;
  right: -2px;
  bottom: -1px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  color: var(--text);
  background: var(--bg-surface);
  box-shadow: 0 1px 5px rgba(var(--shadow-rgb), 0.2);
  font-size: 14px;
  pointer-events: none;
}

.name-line, .level-copy, .info {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 9px;
  align-items: center;
}

h1 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--title);
}

.role {
  padding: 2px 7px;
  background: var(--theme-soft-bg);
  color: color-mix(in srgb, var(--primary-active) 75%, var(--title));
  font-size: 12px;
  border-radius: 5px;
  font-weight: 600;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text);
  font-size: 12px;
  &::before {
    content: "";
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--warning);
  }
  &.active::before { background: var(--accent-geek); }
}

.handle, .note, .info {
  margin: 5px 0 0;
  line-height: 1.5;
  font-size: 13px;
  color: var(--text);
}

.note, .info { margin-top: 12px; font-size: 14px; }
.info a { color: var(--primary-active); }

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 20px -8px 17px;
  text-align: center;
  div { display: flex; flex-direction: column-reverse; gap: 4px; }
  dd {
    margin: 0;
    font: inherit;
    font-size: 21px;
    font-variant-numeric: tabular-nums;
    font-weight: 650;
    line-height: 1.25;
    color: var(--title);
  }
  dt { font-size: 13px; color: var(--text); }
}

.level {
  border-top: 1px solid var(--border);
  padding-top: 13px;
  font-size: 12px;
  color: var(--text);
  strong { color: var(--title); font-weight: 600; }
}
.experience { margin-left: auto; }
.level-track {
  margin-top: 10px;
  height: 4px;
  background: var(--bg-subtle);
  border-radius: var(--radius-pill);
  span { display: block; height: 100%; background: var(--primary); border-radius: inherit; }
}

.shortcuts {
  overflow: hidden;
  a {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 14px;
    padding: 0 18px;
    min-height: 52px;
    color: var(--title);
    text-decoration: none;
    font-size: 15px;
    font-weight: 500;
    &:hover, &:focus-visible { background: var(--bg-hover); }
    &:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: -3px; }
    + a { border-top: 1px solid var(--bg-subtle); }
  }
  .shortcut-icon { color: var(--primary-active); font-size: 18px; }
  .chevron { color: var(--muted); font-size: 13px; }
}

@media (max-width: 359px) {
  .account-overview { padding: 16px 14px; }
  .identity { gap: 10px; }
  .photo { width: 54px; height: 54px; }
  h1 { font-size: 19px; }
  .stats dt { font-size: 12px; }
}
</style>
