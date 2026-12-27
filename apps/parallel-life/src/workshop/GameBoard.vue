<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { allowed, faces, names, unit, type Board, type Level } from "./board";
import TileArt from "./TileArt.vue";

const props=defineProps<{level:Level; board:Board; active:boolean; busy:boolean}>();
const emit=defineEmits<{play:[n:number]}>();
const grid=ref<HTMLElement>();
// 船移到点击的格子后，该格会禁用。将焦点交给棋盘，允许紧接着用方向键走下一步。
watch(()=>props.board.position,async()=>{
  if (!props.active || props.level.kind!=="sail" || props.board.status!=="playing") return;
  await nextTick();
  grid.value?.focus({preventScroll:true});
});
const progress = computed(()=>{
  const {level,board} = props;
  const item = level.kind==="sail" ? "星星" : level.kind==="pairs" ? "配对" : level.target==="1" ? "亮灯" : "熄灯";
  return item+" "+board.progress+"/"+board.total;
});

// 同一份可见信息用于图案、可访问名称和按键，不把背面内容暴露给读屏。
const tiles = computed(()=>{
  const {level,board} = props;
  return board.cells.map((c,n)=>{
    let icon:string, label:string;
    const matched=board.matched.has(n);
    if (level.kind==="pairs") {
      const shown=matched || board.open.includes(n) || board.status==="lost";
      icon=shown ? c : "?";
      label=shown ? (matched?"已配对 ":"")+faces[c.charCodeAt(0)-65] : "未翻开";
    } else if (level.kind==="lamp") {
      icon=c;
      label=c==="1"?"亮灯":"暗灯";
    } else {
      icon=board.position===n ? "S" : c==="E" ? "port" : c;
      label=icon==="S" ? (c==="E"?"船在灯塔":"帆船") : c==="E"?"灯塔":c==="#"?"礁石":c==="*"?"星星":"水面";
    }
    return {icon,matched,label:"第"+(Math.floor(n/level.width)+1)+"行第"+(n%level.width+1)+"列 "+label,
      playable:props.active && allowed(level,board,n)};
  });
});
</script>

<template>
  <section class="maker-sea" :class="'sea-'+level.kind" :aria-label="active?'游戏棋盘':'棋盘预览'">
    <div class="sea-status">
      <b>{{ active ? progress : names[level.kind] }}</b>
      <span>{{ active ? "剩余 " : "上限 " }}{{ level.limit-board.spent }} {{ unit(level) }}</span>
    </div>
    <div ref="grid" class="maker-board" tabindex="-1" :style="{gridTemplateColumns:'repeat('+level.width+', minmax(0,1fr))'}">
      <button v-for="(tile,n) in tiles" :key="n" type="button"
        :aria-label="tile.label" :disabled="!tile.playable" :aria-disabled="busy || !tile.playable" :data-face="tile.icon"
        :class="{ready:tile.playable,matched:tile.matched}" @click="emit('play',n)">
        <TileArt :icon="tile.icon"/>
      </button>
    </div>
    <p v-if="board.status==='won'" class="sea-won" role="status">通关了！共用 {{ board.spent }} {{ unit(level) }}</p>
    <p v-else-if="board.status==='lost'" role="status">次数用完了，再试一次吧。</p>
    <p v-else-if="!active">关卡预览 · 开始试玩后可操作</p>
    <p v-else-if="level.kind==='sail'" role="status">
      {{ board.progress===board.total ? "星星集齐了，驶向灯塔！" : "点黄框内的相邻格，或按方向键航行" }}
    </p>
    <p v-else-if="level.kind==='pairs'" role="status">
      {{ board.open.length===2?"这两张不同，再翻一张继续。":board.open.length?"再选一张，找出它的伙伴。":"翻开两张相同的牌。" }}
    </p>
    <p v-else>点灯笼，翻转本格和{{ level.pattern==="cross"?"上下左右":"斜对角" }}相邻灯笼</p>
  </section>
</template>
