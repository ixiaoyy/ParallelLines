<template>
  <section class="receipts panel" aria-label="核对与投递记录">
    <h3>核对与投递记录</h3>
    <p class="muted">{{ history.owner.plan.repository }} · 时间按订阅时区显示。服务接收邮件不等于收件箱已收到。</p>
    <p v-if="!history.items.length">还没有核对记录。启用后，首读成功只会建立基线。</p>
    <ol v-else class="entries">
      <li v-for="event in history.items" :key="event.id" class="entry">
        <div class="between">
          <strong>{{ findings[event.finding] }}</strong>
          <time :datetime="event.scheduled_at" class="muted">{{ timing(event.scheduled_at) }} · 计划时间</time>
        </div>
        <p v-if="event.checked_at" class="muted">记录时间：{{ timing(event.checked_at) }}</p>
        <p v-if="event.source_issue">{{ sourceIssues[event.source_issue] }}；不据此判断没有更新。</p>
        <p v-if="event.release">
          <span v-if="event.previous && event.previous.tag !== event.release.tag">{{ event.previous.tag }} → </span>
          <a :href="event.release.url" target="_blank" rel="noopener noreferrer">{{ event.release.tag }} ↗</a>
          <span class="muted"> · 发布于 {{ timing(event.release.published_at) }}</span>
        </p>
        <p>{{ deliveryStates[event.email] }}<span v-if="event.email_at" class="muted"> · {{ timing(event.email_at) }}</span></p>
      </li>
    </ol>
    <button v-if="history.next_before_id" type="button" :disabled="busy" @click="emit('more')">读取更早记录</button>
  </section>
</template>

<script setup lang="ts">
import {
  deliveryStates, displayTime, findings, sourceIssues, type Item, type Receipt,
} from './subscriptionContract'
const props = defineProps<{ history: { owner: Item; items: Receipt[]; next_before_id: string | null }; busy: boolean }>()
const emit = defineEmits<{ more: [] }>()
const timing = (at: string) => displayTime(at, props.history.owner.plan.schedule.timezone)
</script>
