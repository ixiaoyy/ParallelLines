<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { explore, highWater, modes, outcomes, rooms, topics } from "./expedition";
import { useExpedition } from "./useExpedition";
import CavernMap from "./CavernMap.vue";
import "./cavern.scss";

const props = defineProps<{ owner: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const {
  run,state,choices,selected,route,difficulty,busy,invalid,restarting,sending,reviewing,consent,topic,
  note,error,canAsk,read,restart,start,move,ask,stop,reconcile,close,
} = useExpedition(props.owner, () => emit("close"));
const here = computed(() => state.value && !restarting.value ? state.value : explore({ difficulty:difficulty.value,steps:[] }));
const last = computed(() => here.value.log.at(-1));
const preview = computed(() => run.value && route.value && !route.value.reason
  ? explore({ difficulty: run.value.difficulty, steps: [...run.value.steps, route.value.node] }) : null);
const tide = computed(() => here.value.visited.has(3) ? "水闸已开 · 全程可涉水" : highWater(here.value)
  ? "已涨潮 · 低处封路" : "再走 " + (here.value.tide - here.value.turn) + " 步涨潮");
const locks = !!navigator.locks;
const picking = computed(() => !run.value || restarting.value);
const equipment = [
  { id:1, name:"绳索" }, { id:5, name:"镜片" }, { id:7, name:"航海册" }, { id:8, name:"守灯人" },
];
onMounted(() => dialog.value?.showModal());
watch([picking, () => here.value.turn], async () => {
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
});
</script>

<template>
  <dialog class="cavern" aria-label="潮下灯塔" ref="dialog" @cancel.prevent="close">
    <header class="diving-header">
      <div><small>雾港 · 探索冒险</small><h2>潮下灯塔</h2></div>
      <button type="button" class="life-secondary" @click="close">关闭探险</button>
    </header>
    <div class="diving-layout">
      <aside>
        <div class="diving-chart">
          <div class="diving-row">
            <strong>{{ rooms[here.position].name }}</strong>
            <span>第 {{ here.turn }} 步</span>
          </div>
          <CavernMap :state="here" :selected="selected" :disabled="picking || busy || reviewing" @select="selected = $event" />
          <div class="diving-legend"><span>● 当前位置</span><span>○ 可前往</span><span>┄ 暂不通行</span></div>
        </div>
        <div class="diving-supplies">
          <div class="diving-row">
            <strong>氧气 {{ here.air }} 格</strong><span>{{ tide }}</span>
          </div>
          <div class="air-gauge" aria-hidden="true">
            <i v-for="i in modes[picking ? difficulty : run!.difficulty].air + 1" :key="i" :class="{ full:i <= here.air, danger:here.air <= 3 }" />
          </div>
          <div class="diving-row" aria-label="已找到的装备和同伴">
            <span v-for="item in equipment" :key="item.id" class="supply" :class="{ owned:here.visited.has(item.id) }">
              {{ here.visited.has(item.id) ? '✓' : '·' }} {{ item.name }}
            </span>
          </div>
        </div>
        <details class="diving-notes">
          <summary>看懂海图和涨潮规则</summary>
          <p>每走一段消耗 1 格氧气。只在第一次经过盐泉时补 2 格。涨潮会封住盐泉与镜砂滩、镜砂滩与沉书库、沉书库与灯塔之间的路。到过排潮闸后，这些路重新开放。</p>
          <p>上层从断索桥进塔需要绳索，下层从沉书库进塔需要镜片。救出守灯人后可搭升降梯回到回声厅。最后一格氧气可以用来抵达出口。</p>
        </details>
      </aside>
      <section class="diving-actions">
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="note" role="status" class="diving-saved">{{ note }}</p>
        <template v-if="!owner">
          <h3>失联的守灯人</h3>
          <p>海面下，一座倒悬的灯塔只剩最后一道光。找到守灯人，在氧气耗尽前带他返回潮井口。</p>
          <RouterLink class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=tide-cavern'}}">登录后探险</RouterLink>
        </template>
        <template v-else-if="!restarting && (invalid || (!run && error))">
          <button type="button" class="life-secondary" @click="read">重新读取存档</button>
          <button type="button" class="life-secondary" v-if="invalid" @click="restart">核对后重新出发</button>
        </template>
        <template v-else-if="picking">
          <h3>{{ restarting ? "重新出发" : "一盏灯发出的求救信号" }}</h3>
          <p>海面下，倒悬的灯塔正在闪烁。挑一条路找到守灯人，再带他回到潮井口。若能带回沉书库的航海册，还有另一种结局。</p>
          <div class="diving-routes">
            <button v-for="(setting,id) in modes" :key="id" :aria-pressed="difficulty === id" type="button"
              :disabled="busy" @click="difficulty = id">
              <strong>{{ setting.title }}</strong>
              <span>{{ setting.air }} 格氧气 · 走 {{ setting.tide }} 步后涨潮</span>
            </button>
          </div>
          <p v-if="restarting" class="diving-warn">确认后替换本次路线和向导记录，不会修改图鉴或其他故事。</p>
          <p class="diving-saved">本机游玩免费，确认每一步后自动保存。关闭页面后，可以回到这里继续。</p>
          <div class="diving-row">
            <button type="button" class="life-primary" :disabled="busy" @click="start">{{ restarting ? "确认替换路线" : "下潜" }}</button>
            <button v-if="restarting" type="button" class="life-secondary" :disabled="busy" @click="read">返回原存档</button>
          </div>
        </template>
        <template v-else-if="run && state">
          <template v-if="state.status === 'exploring'">
            <h3>{{ state.visited.has(8) ? "带守灯人回到潮井口" : "找到倒悬灯塔的守灯人" }}</h3>
            <p>{{ last?.event ?? rooms[0].text }}</p>
            <div v-if="!reviewing" class="diving-routes" aria-label="相邻路线">
              <button type="button" v-for="item in choices" :key="item.node" :aria-pressed="selected === item.node"
                :disabled="busy || !!item.reason" @click="selected = item.node">
                <strong>{{ item.label }}</strong>
                <span>{{ item.reason || item.hint }}</span>
                <small v-if="!item.reason">抵达后 {{ item.airAfter }} 格</small>
              </button>
            </div>
            <p v-if="preview?.status === 'exhausted' && !reviewing"
              class="diving-warn">这一步将耗尽氧气，无法完成救援。</p>
            <p v-else-if="preview?.status === 'cutoff' && !reviewing" class="diving-warn">抵达时潮水会封住全部退路。换条路，或先开排潮闸。</p>
            <button v-if="!reviewing" class="life-primary" type="button" :disabled="busy || !route || !!route.reason"
              @click="move">确认前往{{ route?.label }}</button>
          </template>
          <template v-else>
            <h3>{{ outcomes[state.status] }}</h3>
            <p v-if="state.status === 'cutoff'">涨潮封住了唯一的退路。下次先到排潮闸，或者在水位升高之前离开镜砂滩。</p>
            <p v-else-if="state.status === 'exhausted'">气压表上的指针落到了底。下次可以先去盐泉补给，救人后搭升降梯抄近路。</p>
            <p v-else>{{ last?.event }}</p>
          </template>
          <p v-if="run.guide?.state === 'pending' && !sending" class="diving-warn" role="alert">
            第 {{ run.guide.at }} 步的向导请求结果未确认。请先核对本人钱包；可以继续本机探险，不会自动重发。
          </p>
          <div class="diving-row" v-if="!reviewing">
            <button type="button" v-if="canAsk" class="life-secondary" :disabled="busy" @click="reviewing = true">询问 AI 向导</button>
            <button type="button" v-if="sending" class="life-secondary" @click="stop">停止等待</button>
            <button type="button" v-if="run.guide?.state === 'pending' && !sending && locks"
              class="life-secondary" :disabled="busy" @click="reconcile">已核对钱包</button>
            <button type="button" class="life-secondary" v-if="run.guide?.state !== 'pending'" :disabled="busy" @click="restart">重新出发</button>
          </div>
          <article class="guide-box" v-if="reviewing">
            <h4>询问向导 · 本局最多一次</h4>
            <label>想了解什么？<select v-model="topic"><option v-for="q in topics" :key="q">{{ q }}</option></select></label>
            <p>只传本局地点、走过的路线、装备、氧气、水位、相邻通路和所选问题。向导不会自动移动或改变装备。</p>
            <label class="guide-check"><input v-model="consent" type="checkbox">确认使用本人工作台模型额度</label>
            <div class="diving-row">
              <button type="button" class="life-primary" :disabled="busy || !consent" @click="ask">确认询问一次</button>
              <button type="button" class="life-secondary" @click="reviewing = consent = false">返回地图</button>
            </div>
          </article>
          <p v-if="sending" role="status">正在等待向导。停止等待不会撤销已发请求。</p>
          <article class="guide-box" v-if="run.guide?.state === 'done'">
            <strong>第 {{ run.guide.at }} 步 · 向导手记</strong>
            <p>{{ run.guide.text }}</p>
            <small>AI 演绎，以当前海图和路线限制为准。</small>
          </article>
          <p v-if="run.guide?.state === 'closed'" class="diving-saved">已封存本局的向导请求。</p>
          <details v-if="state.log.length" class="diving-notes">
            <summary>潜行日志 · {{ state.turn }} 步</summary>
            <ol><li v-for="(entry,i) in state.log" :key="i">{{ rooms[entry.node].name }} · 余 {{ entry.air }} 格
              <p>{{ entry.event }}</p></li></ol>
          </details>
        </template>
      </section>
    </div>
  </dialog>
</template>
