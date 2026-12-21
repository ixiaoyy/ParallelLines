<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { Modal, message } from "ant-design-vue";
import { apiBlob, apiGet, apiPost, apiSessionRevision } from "@/shared/api/client";
import { uiText as t } from "@/shared/i18n/locale";
import { IS_ADMIN_SITE, SITE_LINKS } from "@/shared/site/links";
import { useAdminDraftGuard } from "@/features/admin/useAdminDraftGuard";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import UiButton from "@/shared/ui/Button.vue";
import {
  type Manage,
  type AdminEntry,
  type Mail,
  sendForm,
  statusText,
  options,
  failure,
} from "@/features/dongjing/api";
import "@/features/dongjing/dongjing.scss";

const base = "/admin/dongjing";
const rows = ref<Manage>(),
  tab = ref(0),
  loading = ref(false),
  busy = ref(false),
  error = ref(""),
  preview = ref(""),
  file = ref<File>(),
  modal = ref("");
const reason = ref(""),
  decision = ref(""),
  mail = ref<Mail>();
const tabs = ["内容管理", "投稿审核", "数据统计"];
const pending = computed(() => rows.value?.inbox.filter((x) => x.status === "pending").length ?? 0);
const blank = () => ({
  issue: 1,
  position: 1,
  kind: "reply",
  title: "",
  source: "",
  context: "",
  attribution: "",
  permission: "",
  redacted: false,
  prompt: "",
  cut: 0,
  answer: "",
});
const form = ref(blank()),
  id = ref(""),
  submission = ref(""),
  version = ref("");
const originalForm = ref("");
const canDiscard = useAdminDraftGuard(() =>
  modal.value === "edit" ? Boolean(file.value) || JSON.stringify(form.value) !== originalForm.value
    : modal.value === "review" && Boolean(reason.value.trim()),
);
let epoch = 0,
  versionImage = 0;
function close() {
  modal.value = "";
  file.value = undefined;
  reason.value = "";
  error.value = "";
  versionImage++;
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = "";
}
onUnmounted(() => {
  epoch++;
  close();
});
async function load() {
  const key = ++epoch;
  error.value = "";
  loading.value = true;
  try {
    const result = await apiGet<Manage>(base, options());
    if (epoch === key) rows.value = result;
  } catch (e) {
    if (epoch === key) {
      error.value = failure(e);
      rows.value = undefined;
    }
  } finally {
    if (epoch === key) loading.value = false;
  }
}
/** 切换工作区时重读最新票数与待审状态，不沿用进入后台时的统计。 */
function switchTab(next: number) {
  tab.value = next;
  rows.value = undefined;
  void load();
}
// 权限改变不保留审核预览或前一身份的收件箱。
watch(
  apiSessionRevision,
  () => {
    close();
    rows.value = undefined;
    busy.value = false;
    void load();
  },
  { immediate: true },
);
async function action(work: () => Promise<unknown>) {
  if (busy.value) return;
  const key = epoch;
  busy.value = true;
  error.value = "";
  try {
    await work();
    if (key !== epoch) return;
    close();
    message.success(t("已保存"));
    await load();
  } catch (e) {
    if (key === epoch) error.value = failure(e);
  } finally {
    busy.value = false;
  }
}
// 管理图片只以账号凭据取回，不能把待审图片生成公开链接。
async function picture(key: string, isMail = false) {
  const serial = ++versionImage;
  try {
    const { blob } = await apiBlob(base + "/images/" + key + (isMail ? "?mail=true" : ""), options());
    if (serial === versionImage) preview.value = URL.createObjectURL(blob);
  } catch (e) {
    if (serial === versionImage) error.value = failure(e);
  }
}
function edit(row?: AdminEntry, input?: Mail) {
  close();
  modal.value = "edit";
  id.value = row?.id ?? "";
  submission.value = input?.id ?? "";
  version.value = row?.updated_at ?? "";
  form.value = blank();
  if (row) {
    const { issue, position, kind, title, source, context, attribution, permission, redacted, prompt, cut, answer } =
      row;
    form.value = {
      issue,
      position,
      kind,
      title,
      source,
      context,
      attribution,
      permission,
      redacted,
      prompt,
      cut,
      answer,
    };
    void picture(row.id);
  } else if (input) {
    form.value.source = input.source;
    if (input.has_image) void picture(input.id, true);
  }
  originalForm.value = JSON.stringify(form.value);
}
function upload(event: Event) {
  const next = (event.target as HTMLInputElement).files?.[0];
  if (!next) return;
  versionImage++;
  if (preview.value) URL.revokeObjectURL(preview.value);
  file.value = next;
  preview.value = URL.createObjectURL(next);
  form.value.redacted = false;
  error.value = "";
}
function draft() {
  if (!preview.value) {
    error.value = t("请提供展示图片");
    return;
  }
  void action(() =>
    sendForm(
      base + "/draft" + (id.value ? "?item_id=" + id.value : ""),
      { ...form.value, submission_id: submission.value || null, version: version.value || null },
      file.value,
    ),
  );
}
function handle(input: Mail) {
  close();
  modal.value = "review";
  mail.value = input;
  decision.value = input.kind === "report" ? "resolved" : "supplement";
  if (input.has_image) void picture(input.id, true);
}
function review() {
  if (!reason.value.trim()) return;
  void action(() =>
    apiPost(base + "/review/" + mail.value!.id, { status: decision.value, reason: reason.value }, options()),
  );
}
function release(row: AdminEntry) {
  const publish = row.status !== "published";
  Modal.confirm({
    title: t(publish ? "确认授权、脱敏及预览后发布？" : "下架后原图不再公开，继续？"),
    okText: t(publish ? "发布" : "下架"),
    cancelText: t("取消"),
    content: row.title,
    onOk: () =>
      action(() =>
        apiPost(
          base + "/publish/" + row.id,
          { status: publish ? "published" : "hidden", version: row.updated_at },
          options(),
        ),
      ),
  });
}
function inspect(row: AdminEntry) {
  close();
  modal.value = "preview";
  form.value = { ...row };
  void picture(row.id);
}
</script>
<template>
  <div class="dj" :class="{ 'dj--console': IS_ADMIN_SITE }">
    <header v-if="!IS_ADMIN_SITE" class="dj-top">
      <div class="dj-wrap dj-row">
        <RouterLink to="/admin">← {{ t("平行线后台") }}</RouterLink
        ><strong>{{ t("什么动静管理") }}</strong>
        <div class="dj-actions">
          <RouterLink to="/dongjing">{{ t("查看栏目") }}</RouterLink
          ><LanguageSwitcher />
        </div>
      </div>
    </header>
    <div class="dj-wrap">
      <div class="dj-row dj-heading">
        <h1>{{ t("什么动静") }}</h1>
        <a v-if="IS_ADMIN_SITE" :href="SITE_LINKS.dongjing" target="_blank" rel="noreferrer">{{ t("查看栏目") }} ↗</a>
        <UiButton :disabled="busy || !rows" @click="edit()">{{ t("新增内容") }}</UiButton>
      </div>
      <nav class="dj-issues">
        <button v-for="(title, i) in tabs" :key="title" :disabled="busy || loading" :aria-pressed="tab === i" @click="switchTab(i)">
          {{ t(title) }} {{ i === 1 && rows ? pending : "" }}
        </button>
      </nav>
      <p v-if="error && !modal" role="alert">
        {{ error }} <button @click="load">{{ t("重试") }}</button>
      </p>
      <section v-if="rows" class="dj-box dj-pad">
        <template v-if="tab === 0">
          <p v-if="!rows.items.length">{{ t("尚未编排内容。保存草稿，核对图片和来源后再发布。") }}</p>
          <article v-for="r in rows.items" :key="r.id" class="dj-line dj-row">
            <div class="dj-grow">
              <small
                >{{ t("第 {n} 期", { n: r.issue }) }} · {{ r.position }} · #{{ r.id }} ·
                {{ t(statusText[r.status]) }}</small
              >
              <h3>{{ r.title }}</h3>
              <p>{{ r.attribution }}</p>
            </div>
            <div v-if="r.status !== 'withdrawn'" class="dj-actions">
              <button @click="inspect(r)">{{ t("预览") }}</button>
              <button v-if="r.status !== 'published'" @click="edit(r)">{{ t("编辑") }}</button>
              <UiButton
                :disabled="busy || (r.status !== 'published' && (!r.permission || !r.redacted))"
                :tone="r.status === 'published' ? 'danger' : 'primary'"
                @click="release(r)"
                >{{ t(r.status === "published" ? "下架" : "发布") }}</UiButton
              >
            </div>
          </article>
        </template>
        <template v-else-if="tab === 1">
          <p v-if="!rows.inbox.length">{{ t("暂无投稿或举报") }}</p>
          <article v-for="m in rows.inbox" :key="m.id" class="dj-line dj-row">
            <div class="dj-grow">
              <b>#{{ m.id }} {{ t(m.kind === "report" ? "举报" : "投稿") }} · {{ t(statusText[m.status]) }}</b>
              <span v-if="m.item_id"> · {{ t("关联内容") }} #{{ m.item_id }}</span>
              <p>{{ m.note || m.source || t("截图") }}</p>
              <small>{{ m.reason }}</small>
            </div>
            <button v-if="m.status === 'pending'" @click="handle(m)">{{ t("处理") }}</button>
            <button v-if="m.status === 'approved' && !m.item_id" @click="edit(undefined, m)">
              {{ t("编入期刊") }}
            </button>
          </article>
        </template>
        <template v-else>
          <p>{{ t("按独立身份统计，改分不增加票数。") }}</p>
          <article v-for="r in rows.items" :key="r.id" class="dj-line dj-row">
            <b>{{ r.title }}</b
            ><span>{{ t("已读 {r} · 评分 {s} · 收藏 {f}", { r: r.reads, s: r.votes, f: r.favorites }) }}</span>
          </article>
        </template>
      </section>
      <p v-else-if="!error">{{ t("正在加载…") }}</p>
    </div>
    <Modal
      :open="!!modal"
      :footer="null"
      :title="t(modal === 'edit' ? '编辑内容' : modal === 'review' ? '处理' : '预览')"
      destroy-on-close
      :width="620"
      :closable="!busy"
      :mask-closable="false"
      @cancel="canDiscard() && close()"
    >
      <form v-if="modal === 'review' && mail" class="dj-form" @submit.prevent="review">
        <p>{{ mail.note }}</p>
        <a v-if="mail.source" :href="mail.source" target="_blank" rel="noreferrer">{{ mail.source }}</a>
        <img v-if="preview" :src="preview" class="dj-preview" :alt="t('待审图片')" />
        <select v-model="decision" :aria-label="t('审核结论')">
          <option
            v-for="s in mail.kind === 'report' ? ['resolved'] : ['supplement', 'rejected', 'approved']"
            :key="s"
            :value="s"
          >
            {{ t(statusText[s]) }}
          </option>
        </select>
        <textarea v-model="reason" required maxlength="500" :placeholder="t('处理说明（必填）')" />
        <p>{{ t("采纳不会公开图片。举报需要下架时先在内容管理中下架。") }}</p>
        <UiButton type="submit" :disabled="!reason.trim() || busy || (mail.has_image && !preview)">{{
          t("确认处理")
        }}</UiButton>
      </form>
      <form v-if="modal === 'edit'" class="dj-form" @submit.prevent="draft">
        <div class="dj-actions">
          <label
            >{{ t("期号") }}<input v-model.number="form.issue" type="number" required min="1" max="2147483647"
          /></label>
          <label
            >{{ t("排序") }}<input v-model.number="form.position" type="number" required min="1" max="2147483647"
          /></label>
          <select v-model="form.kind" :aria-label="t('分类')">
            <option value="reply">{{ t("神回复") }}</option>
            <option value="news">{{ t("各地趣闻") }}</option>
          </select>
        </div>
        <input v-model="form.title" required maxlength="120" :placeholder="t('不剧透的标题')" />
        <textarea v-model="form.context" maxlength="1200" :placeholder="t('前情（选填）')" />
        <input v-model="form.source" type="url" required maxlength="2048" :placeholder="t('原帖或报道网址')" />
        <input
          v-model="form.attribution"
          required
          maxlength="160"
          :placeholder="t('来源标注，新闻请写地点与报道日期')"
        />
        <label
          >{{ t("展示图片") }}<input type="file" accept="image/png,image/webp,image/jpeg" @change="upload"
        /></label>
        <small>{{
          t("静态 JPG、PNG、WebP，单张不超过 5 MB、2400 万像素。请遮住头像、昵称、联系方式与订单号。")
        }}</small>
        <label
          >{{ t("遮挡起点") }} · {{ form.cut }}%<input v-model.number="form.cut" type="range" min="0" max="100"
        /></label>
        <small>{{ t("0 直接展示，1–99 遮住图片下半段，100 只揭晓文字后续。") }}</small>
        <input v-if="form.cut" v-model="form.prompt" maxlength="60" required :placeholder="t('揭晓按钮文案')" />
        <textarea
          v-model="form.answer"
          maxlength="1200"
          :required="form.cut === 100"
          :placeholder="t('揭晓后补充的事实或后续')"
        />
        <div v-if="preview" class="dj-crop">
          <img :src="preview" alt="" /><span v-if="form.cut > 0 && form.cut < 100" :style="{ top: form.cut + '%' }" />
        </div>
        <textarea v-model="form.permission" maxlength="500" :placeholder="t('授权依据与范围（仅后台可见）')" />
        <label><input v-model="form.redacted" type="checkbox" />{{ t("已核对来源、授权和整图脱敏") }}</label>
        <UiButton type="submit" :disabled="busy">{{ t("保存草稿") }}</UiButton>
      </form>
      <section v-if="modal === 'preview'" class="dj-form">
        <h3>{{ form.title }}</h3>
        <p>{{ form.context }}</p>
        <div v-if="preview" class="dj-crop">
          <img :src="preview" :alt="form.title" /><span
            v-if="form.cut > 0 && form.cut < 100"
            :style="{ top: form.cut + '%' }"
          />
        </div>
        <img v-if="preview && form.cut && form.cut < 100" class="dj-preview" :src="preview" :alt="form.title" />
        <p v-if="form.cut">{{ form.prompt }}</p>
        <p v-if="form.answer">{{ form.answer }}</p>
        <a :href="form.source" target="_blank" rel="noreferrer">{{ form.attribution }}</a>
        <p>{{ form.permission }}</p>
      </section>
      <p v-if="error" role="alert">{{ error }}</p>
    </Modal>
  </div>
</template>
