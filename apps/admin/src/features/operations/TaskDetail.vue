<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Drawer } from "ant-design-vue";
import { UiButton, uiText as t } from "@management";
import { timeLabel, resultLabel, stateLabel } from "../automation/runs";
import { actionLabels, badge, cadence, dailyKey, taskTitle, explain, label, open, requests, useHistory,
  type Board, type Entry, type Slot, type Act, type Ticket } from "./board";

const props = defineProps<{ row: Entry; board: Board }>();
const emit = defineEmits<{ close: []; refresh: [] }>();
const feedback = ref<HTMLElement>();
const busy = ref(false);
const notice = ref("");
const error = ref("");
const batch = ref("");
const action = ref<Act>(props.row.actions?.[0] ?? "review");
const slots = ref<Slot[]>([...(props.row.slots ?? [])]);
const changed = computed(() => [...slots.value].sort().join() !== props.row.slots?.join());
const needsRevision = computed(() => props.row.mode === "project" && ["publish","rollback"].includes(action.value));
const canRollback = computed(() => action.value !== "rollback" ||
  (!props.row.stale && /^[0-9a-f]{40}$/.test(props.row.observation?.revision ?? "")));
const validBatch = computed(() => needsRevision.value ? canRollback.value && /^[0-9a-f]{40}$/.test(batch.value) : /^[a-z0-9][a-z0-9._-]{0,79}$/.test(batch.value));
const historyCursor = ref("");
const daily = props.row.key === dailyKey;
const hasHistory = props.board.enabled && (daily || !!props.row.actions?.length);
const history = useHistory(props.row.key,historyCursor,hasHistory);
const page = computed(() => history.data.value ?? []);
const record = computed(() => props.row.ticket);
const link = computed(() => {
  const { entry, observation, origin } = props.row;
  const repo = entry.split("/")[0];
  if (origin !== "actions" || !observation?.run || !/^[\w-]+$/.test(repo)) return "";
  return "https://github.com/ixiaoyy/" + repo + "/actions/runs/" + observation.run;
});

watch(() => props.row.version, () => { slots.value = [...(props.row.slots ?? [])]; });

/** 只有操作人确认才写入，失去回执只读刷新，不替用户再次提交。 */
async function apply(question:string, work:()=>Promise<string>) {
  if (busy.value || !window.confirm(question)) return;
  busy.value = true;
  notice.value = error.value = "";
  try {
    notice.value = await work();
    historyCursor.value = "";
  } catch (e) {
    error.value = explain(e);
  } finally {
    busy.value = false;
    emit("refresh");
    if (hasHistory) void history.refetch();
    // 操作后按钮有可能变为不可用；将焦点交给本次结果，保留抽屉键盘退出。
    await nextTick();
    feedback.value?.focus();
  }
}
/** 专用计划只允许启停，不创建交接申请，也不借用圈子的其他时段。 */
function toggleDaily() {
  const pause = !!props.row.slots?.length;
  const prompt = pause ? "暂停自动发布？已发布的内容会保留。" : "启用每日采集并直接发布符合条件的原图？";
  void apply(t(prompt), async () => {
    await requests.change(props.row.key, { version: props.row.version ?? 0, slots: pause ? [] : ["10:00"] });
    return t(pause ? "已暂停" : "已启用");
  });
}
function schedule() {
  const next = [...slots.value].sort();
  const text = next.join(" / ") || t("已暂停");
  void apply(t("确认调整 {name} 的时段为 {time}？已入队的任务不变。",{name:taskTitle(props.row),time:text}),async () => {
    await requests.change(props.row.key,{ version:props.row.version ?? 0, slots:next });
    return t("已更新原执行器的排期");
  });
}
function request() {
  const refresh = action.value === "refresh";
  // 回退申请绑定管理员实际看到的来源版本。界面展示两个版本，服务端按完整转换去重。
  const key = refresh ? String(Math.floor(Date.parse(props.board.generated_at)/300000))
    : action.value === "rollback" ? props.row.observation!.revision! + batch.value : batch.value;
  const question = refresh ? t("访问原站刷新榜单？五分钟内复用同一次请求。")
    : t("提交 {name} · {action} · {batch}？只登记申请，不执行脚本。",{name:taskTitle(props.row),action:t(actionLabels[action.value]),batch:action.value === "rollback" ? key.slice(0,40)+" → "+batch.value : key});
  void apply(question,async () => {
    const value = await requests.submit(props.row.key,{batch:key, action:action.value});
    batch.value = "";
    return "#" + value.id + " · " + label(value.status);
  });
}
function batchLabel(item: Ticket) {
  return item.action === "rollback" ? item.batch.slice(0,40) + " → " + item.batch.slice(40) : item.batch;
}
function decide(item: Ticket, approve: boolean) {
  const prompt = approve ? t("批准后仍须原运维入口认领。确认交接？") : t("确认撤回该申请？");
  void apply("#" + item.id + " · " + batchLabel(item) + "\n" + prompt,async () => {
    const value = await requests.decide(item.id, {decision:approve ? "approve" : "cancel"});
    return label(value.status);
  });
}
</script>

<template>
  <Drawer :open="true" :title="taskTitle(row)" width="min(475px, 100vw)" :closable="!busy"
    :mask-closable="!busy" :keyboard="!busy" @close="emit('close')">
    <div class="task-detail">
      <header><span>{{ t(row.group) }} / {{ t(row.owner) }}</span><strong>{{ badge(row) }}</strong></header>
      <p>{{ t(row.note) }}</p>
      <dl>
        <div><dt>{{ t("执行入口") }}</dt><dd><code>{{ row.entry }}</code></dd></div>
        <div><dt>{{ t("执行方式") }}</dt><dd>{{ cadence(row.schedule) }}</dd></div>
        <div v-if="row.next_at"><dt>{{ t("预计下次") }}</dt><dd>{{ timeLabel(row.next_at,true) }}</dd></div>
        <div v-if="row.latest"><dt>{{ t("队列结果") }}</dt><dd>
          <RouterLink :to="{ path:'/automation/runs', query:{run:row.latest.id} }">
            #{{ row.latest.id }} · {{ stateLabel(row.latest) }} · {{ resultLabel(row.latest) }}
          </RouterLink>
        </dd></div>
        <div v-if="row.latest"><dt>{{ t("最近记录") }}</dt><dd>{{ timeLabel(row.latest.finished_at || row.latest.created_at,true) }}</dd></div>
        <div v-if="row.origin || row.heartbeat"><dt>{{ t("观测时间") }}</dt><dd>{{ row.heartbeat ? timeLabel(row.heartbeat,true) : t("待观测") }}</dd></div>
        <div v-if="row.observation"><dt>{{ t("原入口状态") }}</dt><dd>{{ label(row.observation.status) }}</dd></div>
        <div v-if="row.observation?.last_at"><dt>{{ t("原入口最近记录") }}</dt><dd>{{ timeLabel(row.observation.last_at,true) }}</dd></div>
        <div v-if="row.observation?.revision"><dt>{{ t("观测版本") }}</dt><dd><code>{{ row.observation.revision }}</code></dd></div>
      </dl>
      <p v-if="row.stale" class="task-caution">{{ t("观测过期，先核对原执行器。") }}</p>
      <p v-else-if="row.origin && !row.heartbeat">{{ t("仅有登记信息，尚未收到原入口的观测。") }}</p>
      <nav>
        <a v-if="link" :href="link" target="_blank" rel="noopener noreferrer">GitHub Actions ↗</a>
        <RouterLink v-if="row.task" :to="{path:'/automation/runs',query:{task:row.task}}">{{ t("查看任务记录") }} →</RouterLink>
        <RouterLink v-if="row.source" :to="{path:'/automation/workflows',query:{create:row.source}}">{{ t("新建复核流程") }} →</RouterLink>
        <RouterLink v-if="row.source" :to="{path:'/automation/candidates',query:{source:row.source}}">{{ t("查看候选") }} →</RouterLink>
        <RouterLink v-if="row.mode==='source'" to="/automation/workflows">{{ t("工作流") }} →</RouterLink>
        <RouterLink v-if="row.mode==='project' || (row.mode==='offline' && !daily)" to="/maintenance">{{ t("项目维护") }} →</RouterLink>
        <RouterLink v-if="row.key.startsWith('dongjing')" to="/dongjing">{{ t("什么动静") }} →</RouterLink>
        <RouterLink v-if="row.source==='games' || row.source==='covers'" to="/games/catalog">{{ t("目录管理") }} →</RouterLink>
      </nav>
      <section v-if="row.mode==='channel'">
        <h3>{{ t("栏目时段") }} · {{ t("北京时间") }}</h3>
        <p v-if="!row.controlled">{{ t("原执行器未确认接入，只读展示。") }}</p>
        <template v-else>
          <div class="task-slots">
            <label v-for="s in board.slots" :key="s"><input type="checkbox" v-model="slots" :value="s" :disabled="busy" /> {{ s }}</label>
          </div>
          <p v-if="changed"><b>{{ t("调整后") }}：</b>{{ slots.length ? [...slots].sort().join(" / ") : t("已暂停") }}</p>
          <p>{{ t("取消全部时段即暂停。已入队的任务不变，不补跑。") }}</p>
          <UiButton :disabled="!changed || busy" @click="schedule">{{ t(slots.length ? "保存时段" : "暂停栏目") }}</UiButton>
        </template>
      </section>
      <section v-if="daily">
        <h3>{{ t("自动发布") }}</h3>
        <p>{{ t("本机 Codex 计划在北京时间 10:00 唤醒，晚到当天仍可执行。暂停后停止发布，恢复后不补往日批次。") }}</p>
        <UiButton v-if="row.controlled" :disabled="busy" @click="toggleDaily">
          {{ t(row.slots?.length ? "暂停自动发布" : "启用自动发布") }}
        </UiButton>
        <p v-if="hasHistory && !history.isPending.value && !history.isError.value && !page.length">
          {{ t("尚无执行回执") }}
        </p>
      </section>
      <section v-else-if="hasHistory">
        <h3>{{ t("操作与交接") }}</h3>
        <template v-if="record && open(row)">
          <p><code>{{ row.key }}</code></p>
          <p>#{{ record.id }} · {{ t(actionLabels[record.action]) }} · {{ label(record.status) }}</p>
          <code>{{ batchLabel(record) }}</code>
          <RouterLink v-if="record.job_id" :to="{path:'/automation/runs', query:{ run:record.job_id }}"> · {{ t("查看任务记录") }} #{{ record.job_id }}</RouterLink>
          <p v-if="record.status==='claimed'">{{ t("已认领。结果不明时只核对回执，不重复执行。") }}</p>
          <div v-else class="task-actions">
            <UiButton v-if="record.status==='requested'" :disabled="busy" @click="decide(record,true)">{{ t("批准交接") }}</UiButton>
            <UiButton tone="subtle" :disabled="busy" @click="decide(record,false)">{{ t("撤回申请") }}</UiButton>
          </div>
        </template>
        <template v-else-if="row.mode==='cache'">
          <p>{{ t("五分钟内复用同一次刷新，失败不自动重试。") }}</p>
          <UiButton v-if="board.network" :disabled="busy" @click="request">{{ t("刷新榜单") }}</UiButton>
          <p v-else>{{ t("需同时启用联网与共享缓存。") }}</p>
        </template>
        <form v-else @submit.prevent="request">
          <label v-if="(row.actions || []).length > 1">{{ t("操作类型") }}
            <select v-model="action"><option v-for="a in row.actions" :key="a" :value="a">{{ t(actionLabels[a]) }}</option></select>
          </label>
          <label>{{ t(needsRevision ? "目标提交号" : "业务批次") }}
            <input v-model.trim="batch" :maxlength="needsRevision ? 40 : 80" :placeholder="t(needsRevision ? '40 位小写提交号' : '小写字母、数字、点、短横线或下划线')" required />
          </label>
          <p v-if="!canRollback" role="alert">{{ t("回退前请先更新运行版本观测") }}</p>
          <div v-if="validBatch" class="task-preview">
            <strong>{{ t("交接预览") }}</strong>
            <p>{{ taskTitle(row) }} · {{ t(actionLabels[action]) }} → {{ t(row.owner) }}</p>
            <code>{{ row.observation?.revision ? row.observation.revision + ' → ' : '' }}{{ batch }}</code>
          </div>
          <p>{{ t("同任务同批次只受理一次。批准后由原入口核实执行，不在网页运行脚本。") }}</p>
          <UiButton type="submit" :disabled="busy || !validBatch">{{ t(actionLabels[action]) }}</UiButton>
        </form>
      </section>
      <p v-if="error || notice" ref="feedback" tabindex="-1" :role="error ? 'alert' : 'status'">{{ error || notice }}</p>
      <section v-if="hasHistory && (history.isError.value || page.length)">
        <h3>{{ t(daily ? "执行回执" : "申请历史") }}</h3>
        <p v-if="history.isError.value" role="alert">{{ t("暂时无法读取回执") }}</p>
        <article v-for="item in page.slice(0,20)" :key="item.id">
          <header><b>#{{ item.id }} · {{ t(daily ? "自动发布" : actionLabels[item.action]) }}</b>{{ label(item.status) }}</header>
          <code>{{ batchLabel(item) }}</code>
          <p>{{ timeLabel(item.finished_at || item.claimed_at || item.created_at,true) }}
            <span v-if="item.receipt?.count != null"> · {{ t("{n} 条",{n:item.receipt.count}) }}</span>
            <RouterLink v-if="item.job_id" :to="{path:'/automation/runs',query:{run:item.job_id}}"> · #{{ item.job_id }}</RouterLink>
            <span v-else-if="item.receipt?.run"> · #{{ item.receipt.run }}</span>
          </p>
          <code v-if="item.receipt?.revision">{{ item.receipt.revision }}</code>
        </article>
        <div class="task-actions">
          <UiButton v-if="historyCursor" tone="subtle" @click="historyCursor=''">{{ t("返回首页") }}</UiButton>
          <UiButton v-if="page.length > 20" tone="subtle" @click="historyCursor=page[19].id">{{ t("下一页") }}</UiButton>
        </div>
      </section>
    </div>
  </Drawer>
</template>
