import { reactive, ref, type Ref } from 'vue'
import { ElNotification } from 'element-plus'
import { uid } from '@/utils'

export interface AiShortcutItem {
  id: string
  name: string
  icon: string
  color: string
  prompt: string
  autoSend: boolean
}

export const DEFAULT_SHORTCUTS: AiShortcutItem[] = [
  {
    id: 'sc-weibo',
    name: '微博热搜',
    icon: '微',
    color: '#e6162d',
    prompt: '帮我整理一下最近3小时的微博热搜，按事件热度与核心摘要分点列出',
    autoSend: true
  },
  {
    id: 'sc-weekly',
    name: '写周报',
    icon: '报',
    color: '#2563eb',
    prompt: '请帮我把以下零碎工作记录整理成结构清晰、重点突出的本周周报：',
    autoSend: false
  },
  {
    id: 'sc-translate',
    name: '精准翻译',
    icon: '译',
    color: '#0d9488',
    prompt: '请将下面内容翻译为自然流畅的中/英文，并保留专业术语准确：',
    autoSend: false
  },
  {
    id: 'sc-explain',
    name: '大白话解释',
    icon: '解',
    color: '#7c3aed',
    prompt: '请用通俗易懂的大白话，分 3 点帮我讲清楚：',
    autoSend: false
  }
]

export function useShortcutEditor(
  shortcuts: Ref<AiShortcutItem[]>,
  queryText: Ref<string>,
  persistShortcuts: () => void
) {
  const shortcutDialogVisible = ref(false)
  const editingShortcutId = ref('')
  const shortcutForm = reactive({
    name: '',
    icon: '✦',
    color: '#6366f1',
    prompt: '',
    autoSend: true
  })

  const openAddShortcut = () => {
    editingShortcutId.value = ''
    shortcutForm.name = ''
    shortcutForm.icon = '✦'
    shortcutForm.color = '#6366f1'
    shortcutForm.prompt = ''
    shortcutForm.autoSend = true
    shortcutDialogVisible.value = true
  }

  const openAddShortcutWithCurrentQuery = () => {
    const text = queryText.value.trim()
    editingShortcutId.value = ''
    shortcutForm.name = text.slice(0, 6)
    shortcutForm.icon = text.slice(0, 1) || '✦'
    shortcutForm.color = '#6366f1'
    shortcutForm.prompt = text
    shortcutForm.autoSend = true
    shortcutDialogVisible.value = true
  }

  const openEditShortcut = (item: AiShortcutItem) => {
    editingShortcutId.value = item.id
    shortcutForm.name = item.name
    shortcutForm.icon = item.icon
    shortcutForm.color = item.color
    shortcutForm.prompt = item.prompt
    shortcutForm.autoSend = item.autoSend
    shortcutDialogVisible.value = true
  }

  const saveShortcutForm = () => {
    const name = shortcutForm.name.trim()
    const prompt = shortcutForm.prompt.trim()
    if (!name || !prompt) {
      ElNotification({ title: '提示', type: 'warning', message: '请填写图标名称与 AI 指令内容' })
      return
    }
    if (editingShortcutId.value) {
      const idx = shortcuts.value.findIndex((s) => s.id === editingShortcutId.value)
      if (idx >= 0) {
        shortcuts.value[idx] = {
          ...shortcuts.value[idx],
          name,
          icon: shortcutForm.icon.trim() || name.slice(0, 1),
          color: shortcutForm.color || '#6366f1',
          prompt,
          autoSend: shortcutForm.autoSend
        }
      }
    } else {
      shortcuts.value.push({
        id: `sc-${uid()}`,
        name,
        icon: shortcutForm.icon.trim() || name.slice(0, 1),
        color: shortcutForm.color || '#6366f1',
        prompt,
        autoSend: shortcutForm.autoSend
      })
    }
    persistShortcuts()
    shortcutDialogVisible.value = false
  }

  const removeShortcut = (id: string) => {
    shortcuts.value = shortcuts.value.filter((s) => s.id !== id)
    persistShortcuts()
  }

  return {
    shortcutDialogVisible, editingShortcutId, shortcutForm, openAddShortcut,
    openAddShortcutWithCurrentQuery, openEditShortcut, saveShortcutForm, removeShortcut
  }
}
