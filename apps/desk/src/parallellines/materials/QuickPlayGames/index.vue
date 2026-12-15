<template>
  <div
    class="quick-play-wrapper"
    :style="{
      padding: (componentSetting.padding ?? 16) + 'px',
      color: componentSetting.textColor || '#f8fafc',
      fontFamily: componentSetting.fontFamily || 'inherit',
    }"
  >
    <header class="qp-header">
      <div class="qp-title-group">
        <span class="qp-badge" aria-hidden="true">🎮</span>
        <span class="qp-title">摸鱼一局</span>
        <span class="qp-sub">平行线精选</span>
      </div>
      <div class="qp-actions">
        <button
          type="button"
          class="qp-action-btn"
          :disabled="games.length <= maxItems"
          title="换一批游戏"
          @click.stop="rotateBatch"
        >
          换一批
        </button>
        <a
          class="qp-action-btn qp-more-link"
          href="https://pingxingxian.space/games"
          target="_blank"
          rel="noopener noreferrer"
          @click.stop
        >
          全部 ↗
        </a>
      </div>
    </header>

    <div v-if="loading && !visibleGames.length" class="qp-status" role="status">
      正在加载游戏目录…
    </div>

    <ul v-else class="qp-list" aria-label="精选游戏列表">
      <li v-for="game in visibleGames" :key="game.url" class="qp-item">
        <a
          class="qp-link"
          :href="game.url"
          target="_blank"
          rel="noopener noreferrer"
          :title="game.desc || game.title"
          @click.stop="rememberGame(game)"
        >
          <span class="qp-avatar" :style="{ background: game.color }">{{ game.icon }}</span>
          <span class="qp-info">
            <span class="qp-name">{{ game.title }}</span>
            <span class="qp-desc">{{ game.desc || '点开即玩' }}</span>
          </span>
          <span class="qp-play-tag">开玩 ↗</span>
        </a>
      </li>
    </ul>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, onUnmounted, ref } from 'vue'
import { fetchProjectShortcuts } from '../../publicShortcutCatalog'
import { recordRecentLink, type ShortcutEntry } from '../../shortcutCatalog'

const BUILTIN_FALLBACK_GAMES: ShortcutEntry[] = [
  {
    title: '蛇蛇出洞',
    desc: '按顺序放走彩色小蛇，限时清空棋盘',
    url: 'https://pingxingxian.space/play/snake-escape',
    icon: '蛇',
    color: '#059669',
    category: 'games',
  },
  {
    title: '飞翼灌篮',
    desc: '点按跳跃穿过篮圈，挑战连续进球',
    url: 'https://pingxingxian.space/play/flappy-dunk',
    icon: '篮',
    color: '#d97706',
    category: 'games',
  },
  {
    title: '将军战小兵',
    desc: '与电脑进行经典棋盘策略对弈',
    url: 'https://pingxingxian.space/play/generals-soldiers',
    icon: '将',
    color: '#2563eb',
    category: 'games',
  },
  {
    title: '游戏目录',
    desc: '发现更多可直接游玩的 AI 与独立小游戏',
    url: 'https://pingxingxian.space/games',
    icon: '游',
    color: '#7c3aed',
    category: 'games',
  },
]

const ACCENT_PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777']

function pickAccentColor(title: string, index: number): string {
  const code = title.charCodeAt(0) || index
  return ACCENT_PALETTE[(code + index) % ACCENT_PALETTE.length]
}

export default defineComponent({
  name: 'QuickPlayGames',
  props: {
    element: {
      type: Object,
      default: () => ({}),
    },
    componentSetting: {
      type: Object,
      required: true,
    },
  },
  setup(props) {
    const remoteGames = ref<ShortcutEntry[]>([])
    const loading = ref(false)
    const batchOffset = ref(0)
    let controller: AbortController | null = null

    const maxItems = computed(() => {
      const raw = Number(props.componentSetting?.maxItems)
      if (!Number.isFinite(raw)) return 4
      return Math.min(8, Math.max(2, Math.round(raw)))
    })

    const games = computed<ShortcutEntry[]>(() => {
      const source = remoteGames.value.length > 0 ? remoteGames.value : BUILTIN_FALLBACK_GAMES
      const scope = props.componentSetting?.scope === 'original' ? 'original' : 'all'
      const ordered = scope === 'original'
        ? [
            ...source.filter((g) => g.url.includes('/play/')),
            ...source.filter((g) => !g.url.includes('/play/')),
          ]
        : source
      return ordered.map((item, idx) => ({
        ...item,
        color: item.color === '#1d4ed8' ? pickAccentColor(item.title, idx) : item.color,
      }))
    })

    const visibleGames = computed(() => {
      const list = games.value
      const count = maxItems.value
      if (list.length <= count) return list
      const start = batchOffset.value % list.length
      const result: ShortcutEntry[] = []
      for (let i = 0; i < count; i++) {
        result.push(list[(start + i) % list.length])
      }
      return result
    })

    const rotateBatch = () => {
      if (games.value.length <= maxItems.value) return
      batchOffset.value = (batchOffset.value + maxItems.value) % games.value.length
    }

    const rememberGame = (game: ShortcutEntry) => {
      recordRecentLink({ title: game.title, url: game.url, source: 'games' })
    }

    onMounted(async () => {
      loading.value = true
      controller = new AbortController()
      const timer = window.setTimeout(() => controller?.abort(), 5000)
      try {
        const fetched = await fetchProjectShortcuts(controller.signal, true)
        if (fetched.length > 0) {
          remoteGames.value = fetched
        }
      } catch {
        // 保持内置站内游戏兜底，不阻塞卡片使用。
      } finally {
        window.clearTimeout(timer)
        loading.value = false
        controller = null
      }
    })

    onUnmounted(() => {
      controller?.abort()
      controller = null
    })

    return {
      games,
      visibleGames,
      maxItems,
      loading,
      rotateBatch,
      rememberGame,
    }
  },
})
</script>

<style lang="scss" scoped>
.quick-play-wrapper {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}

.qp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.qp-title-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.qp-badge {
  font-size: 14px;
  line-height: 1;
}

.qp-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.qp-sub {
  font-size: 11px;
  opacity: 0.68;
  white-space: nowrap;
}

.qp-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.qp-action-btn {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.09);
  color: inherit;
  font-size: 11px;
  line-height: 1.4;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;

  &:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.18);
    border-color: rgba(255, 255, 255, 0.3);
  }

  &:disabled {
    opacity: 0.42;
    cursor: default;
  }
}

.qp-status {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  opacity: 0.72;
}

.qp-list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.qp-item {
  min-width: 0;
}

.qp-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: inherit;
  text-decoration: none;
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.14s ease;

  &:hover,
  &:focus-visible {
    background: rgba(255, 255, 255, 0.14);
    border-color: rgba(255, 255, 255, 0.24);
    transform: translateY(-1px);
  }
}

.qp-avatar {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
}

.qp-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.qp-name {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qp-desc {
  font-size: 11px;
  opacity: 0.7;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qp-play-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.24);
  color: #d1fae5;
  font-size: 11px;
  font-weight: 600;
}
</style>
