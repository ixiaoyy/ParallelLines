<template>
  <easy-dialog
    v-model="dialogVisible"
    custom-class="component-editor-dialog"
    :panel-attrs="{ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'desk-component-editor-title', onKeydown: keepFocusInside }"
    width="min(94vw, max(620px, 70vw), 1044px)"
    height="min(88vh, max(580px, 62vw), 868px)"
  >
    <template #title>
      <div class="editor-header">
        <div class="editor-subtitle">
          {{ editId ? $t('编辑组件') : $t('添加组件') }}
        </div>
        <div class="editor-material-row">
          <span class="editor-material-badge" :style="materialMeta.badgeStyle" aria-hidden="true">
            <svg
              v-if="state.formData.material === 'AiSearch'"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
            >
              <path
                d="M11 3.5L12.75 8.75L18 10.5L12.75 12.25L11 17.5L9.25 12.25L4 10.5L9.25 8.75L11 3.5Z"
                fill="currentColor"
              />
              <path
                d="M17.75 14.5L18.55 16.95L21 17.75L18.55 18.55L17.75 21L16.95 18.55L14.5 17.75L16.95 16.95L17.75 14.5Z"
                fill="currentColor"
                opacity="0.72"
              />
            </svg>
            <span v-else class="editor-material-glyph">{{ materialMeta.icon }}</span>
          </span>
          <span id="desk-component-editor-title" class="editor-material-name">{{ materialMeta.name }}</span>
        </div>
      </div>
    </template>
    <template #close>
      <button class="easy-dialog-close editor-close-button" type="button" :aria-label="$t('关闭')" @click="close">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </template>

    <div class="editor-shell">
      <div ref="editorTabs" class="editor-tabs" role="tablist" @keydown="switchTabByKey">
        <button
          id="desk-editor-tab-component"
          type="button"
          role="tab"
          class="editor-tab"
          :class="{ active: activeTab === 'component' }"
          :aria-selected="activeTab === 'component'"
          aria-controls="desk-editor-panel-component"
          :tabindex="activeTab === 'component' ? 0 : -1"
          @click="activeTab = 'component'"
        >
          {{ $t('组件配置') }}
        </button>
        <button
          id="desk-editor-tab-layout"
          type="button"
          role="tab"
          class="editor-tab"
          :class="{ active: activeTab === 'layout' }"
          :aria-selected="activeTab === 'layout'"
          aria-controls="desk-editor-panel-layout"
          :tabindex="activeTab === 'layout' ? 0 : -1"
          @click="activeTab = 'layout'"
        >
          {{ $t('布局与外观') }}
        </button>
      </div>

      <div
        v-show="activeTab === 'component'"
        id="desk-editor-panel-component"
        class="editor-tab-panel scrollbar1"
        role="tabpanel"
        aria-labelledby="desk-editor-tab-component"
      >
        <StandardForm
          v-if="state.formData.componentSetting"
          ref="form"
          :form-data="state.formData.componentSetting"
          :form-conf="state.componentFormConf"
          label-position="left"
          label-width="var(--desk-editor-label-width, 196px)"
        />
      </div>

      <div
        v-show="activeTab === 'layout'"
        id="desk-editor-panel-layout"
        class="editor-tab-panel layout-panel scrollbar1"
        role="tabpanel"
        aria-labelledby="desk-editor-tab-layout"
      >
        <WarnLock v-if="!isLayoutLocked" />
        <el-form label-position="left" label-width="120px" :model="state.formData" class="layout-form">
          <div class="editor-section-title">{{ $t('组件与定位') }}</div>
          <div class="editor-section-fields">
            <el-form-item v-if="!editId" :label="$t('物料组件')">
              <MaterialSelector
                v-model="state.formData.material"
                :disabled="!!editId"
                @change="updateDefaultSetting();updateComponentSetting(false)"
              />
            </el-form-item>
            <el-form-item :label="$t('定位模式')">
              <div class="inline-control">
                <el-radio-group
                  v-model="state.formData.position"
                  :disabled="!!editId"
                  @change="resetSizeForPosition"
                >
                  <el-radio :label="1">
                    {{ $t('栅格模式') }}
                  </el-radio>
                  <el-radio :label="2">
                    {{ $t('Fixed模式') }}
                  </el-radio>
                </el-radio-group>
                <Tips>
                  <div style="line-height: 1.5">
                    <p>{{ $t('positionTips1') }}</p>
                    <p>{{ $t('positionTips2') }}</p>
                  </div>
                </Tips>
              </div>
            </el-form-item>
            <el-form-item v-if="state.formData.position === 2" :label="$t('Fixed方向')">
              <div class="fixed-pos-control">
                <PositionSelector
                  v-model="state.formData.affixInfo.mode"
                  :mode="2"
                  :show-chinese-text="false"
                  @change="handleResetAffix"
                />
                <div class="fixed-offsets">
                  <div class="inline-control">
                    <span class="offset-label">{{ affixY }}</span>
                    <el-input-number
                      v-model="state.formData.affixInfo.y"
                      controls-position="right"
                      style="width: 112px"
                    />
                  </div>
                  <div class="inline-control">
                    <span class="offset-label">{{ affixX }}</span>
                    <el-input-number
                      v-model="state.formData.affixInfo.x"
                      controls-position="right"
                      style="width: 112px"
                    />
                  </div>
                </div>
                <Tips>
                  <div style="line-height: 1.5">
                    <p>{{ $t('fixedTips1') }}</p>
                    <p>{{ $t('fixedTips2') }}</p>
                  </div>
                </Tips>
              </div>
            </el-form-item>
          </div>

          <div class="editor-section-divider" />
          <div class="editor-section-title">{{ $t('组件尺寸') }}</div>
          <div class="editor-section-fields">
            <el-form-item :label="$t('宽度')">
              <div class="inline-control">
                <el-input-number
                  v-model="state.formData.w"
                  controls-position="right"
                  :min="state.formData.position === 1 ? 1 : 40"
                  :max="state.formData.position === 1 ? 12 : 1920"
                  style="width: 112px"
                />
                <span class="unit-text">{{ state.formData.position === 1 ? 'FR' : 'PX' }}</span>
                <Tips>
                  <div style="line-height: 1.5">
                    <p>{{ $t('sizeUnitTips1') }}</p>
                    <p>{{ $t('sizeUnitTips2') }}</p>
                    <p>{{ $t('sizeUnitTips3') }}</p>
                  </div>
                </Tips>
              </div>
            </el-form-item>
            <el-form-item :label="$t('高度')">
              <div class="inline-control">
                <el-input-number
                  v-model="state.formData.h"
                  controls-position="right"
                  :min="state.formData.position === 1 ? 1 : 40"
                  :max="state.formData.position === 1 ? 24 : 1920"
                  style="width: 112px"
                />
                <span class="unit-text">{{ state.formData.position === 1 ? 'FR' : 'PX' }}</span>
              </div>
            </el-form-item>
          </div>

          <div class="editor-section-divider" />
          <div class="editor-section-title">{{ $t('背景与外观') }}</div>
          <div class="editor-section-fields">
            <el-form-item :label="$t('背景')" class="bg-form-item">
              <div class="bg-control-stack">
                <BackgroundSelector
                  v-model:background="state.formData.background"
                  v-model:backdropFilter="state.formData.backdropFilter"
                  :w="state.formData.w"
                  :h="state.formData.h"
                  :position-mode="state.formData.position"
                  show-glass-option
                />
                <BackgroundFilterSelector
                  v-if="state.formData.background.includes('url')"
                  v-model:filter="state.formData.backgroundFilter"
                />
              </div>
            </el-form-item>
            <el-form-item :label="$t('圆角')">
              <div class="inline-control">
                <el-input-number
                  v-model="state.formData.borderRadius"
                  controls-position="right"
                  :min="0"
                  :max="100"
                  style="width: 112px"
                />
                <span class="unit-text">px</span>
              </div>
            </el-form-item>
            <el-form-item :label="$t('阴影')">
              <div class="inline-control full-width">
                <el-input
                  v-model="state.formData.boxShadow"
                  clearable
                  :placeholder="$t('shadowPlaceholder')"
                />
                <Tips :content="$t('shadowTips')" />
              </div>
            </el-form-item>
          </div>

          <div class="editor-section-divider" />
          <div class="editor-section-title">{{ $t('高级') }}</div>
          <div class="editor-section-fields">
            <el-form-item label="zIndex">
              <div class="inline-control">
                <el-input-number
                  v-model="state.formData.zIndex"
                  controls-position="right"
                  :min="0"
                  :max="9999"
                  style="width: 112px"
                />
                <Tips :content="$t('zIndexTips')" />
              </div>
            </el-form-item>
            <el-form-item :label="$t('ID属性注入')">
              <div class="inline-control full-width">
                <el-input
                  v-model="state.formData.customId"
                  :placeholder="$t('组件自定义ID')"
                  clearable
                />
                <Tips :content="$t('customIdTips')" />
              </div>
            </el-form-item>
          </div>
        </el-form>
      </div>
    </div>

    <template #footer>
      <div class="editor-footer">
        <button class="btn" type="button" @click="close">
          {{ $t('取消') }}
        </button>
        <button class="btn btn-primary" type="button" @click="submit">
          {{ $t('确认') }}
        </button>
      </div>
    </template>
  </easy-dialog>
</template>

<script lang="ts">
import { computed, defineAsyncComponent, defineComponent, nextTick, reactive, ref, watch } from 'vue'
import MaterialSelector from '@/components/FormControl/MaterialSelector.vue'
import WarnLock from '@/components/FormControl/WarnLock.vue'
import PositionSelector from '@/plugins/position-selector'
import Tips from '@/components/Tools/Tips.vue'
import TextLoading from '@/components/Tools/TextLoading.vue'
import { useStore } from '@/store'
import { ElNotification } from 'element-plus'
import { uid, clone } from '@/utils'
import StandardForm from '@/plugins/standard-form'
import Setting from '@/materials/setting'
import { MATERIAL_LIST_MAP } from '@/constanst'
import { useI18n } from 'vue-i18n'

const MATERIAL_VISUALS: Record<string, { icon: string; color: string; bg: string }> = {
  QuickPlayGames: { icon: '🎮', color: '#059669', bg: '#d1fae5' },
  AiSearch: { icon: '✦', color: '#2e5be1', bg: '#e0e8fb' },
  Clock: { icon: '◷', color: '#4f46e5', bg: '#eef2ff' },
  HotBoard: { icon: '🔥', color: '#ef4444', bg: '#fef2f2' },
  EventCountdown: { icon: '⧗', color: '#0284c7', bg: '#e0f2fe' },
  SlackCountdown: { icon: '⌛', color: '#d97706', bg: '#fef3c7' },
  TodoList: { icon: '☑', color: '#059669', bg: '#d1fae5' },
  WeatherCard: { icon: '☁', color: '#2563eb', bg: '#dbeafe' },
  AlarmTimer: { icon: '⏰', color: '#dc2626', bg: '#fee2e2' },
  Editor: { icon: '▤', color: '#7c3aed', bg: '#ede9fe' },
  Bookmark: { icon: '⊞', color: '#0284c7', bg: '#e0f2fe' },
  Day: { icon: '▦', color: '#0d9488', bg: '#ccfbf1' },
  CountDown: { icon: '⧗', color: '#db2777', bg: '#fce7f3' },
  Search: { icon: '⌕', color: '#475569', bg: '#f1f5f9' },
  Collection: { icon: '◈', color: '#475569', bg: '#f1f5f9' },
  Empty: { icon: '⛶', color: '#2563eb', bg: '#e6eeff' }
}

const DEFAULT_SETTING: ComponentOptions = {
  position: 1,
  affixInfo: {
    mode: 1,
    x: 10,
    y: 10
  },
  w: 6,
  h: 2,
  background: 'transparent',
  backgroundFilter: 'brightness(0.8)',
  backdropFilter: '',
  material: 'Empty',
  borderRadius: 4,
  boxShadow: '',
  zIndex: 10,
  customId: ''
}

export default defineComponent({
  name: 'BaseConfig',
  components: {
    MaterialSelector,
    BackgroundSelector: defineAsyncComponent({
      loader: () => import('@/components/FormControl/BackgroundSelector.vue'),
      loadingComponent: TextLoading
    }),
    BackgroundFilterSelector: defineAsyncComponent({
      loader: () => import('@/components/FormControl/BackgroundFilterSelector.vue')
    }),
    WarnLock,
    PositionSelector,
    Tips,
    StandardForm
  },
  setup() {
    const store = useStore()

    const form = ref()
    const activeTab = ref<'component' | 'layout'>('component')
    const editorTabs = ref<HTMLElement>()
    let opener: HTMLElement | undefined
    const state = reactive({
      formData: JSON.parse(JSON.stringify(DEFAULT_SETTING)),
      componentFormConf: {}
    })

    const editId = ref('')
    const { t } = useI18n()
    const dialogVisible = ref(false)
    const isLayoutLocked = computed(() => store.isLock)

    const focusActiveTab = () => {
      editorTabs.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    }

    // 弹窗挂载后定位到当前页签；关闭时还原到入口，组件库已关闭时回到添加按钮。
    watch(editorTabs, tabs => {
      if (tabs && dialogVisible.value) focusActiveTab()
    })
    watch(dialogVisible, async visible => {
      if (visible) return
      const target = opener
      opener = undefined
      await nextTick()
      if (dialogVisible.value) return
      const fallback = document.querySelector<HTMLElement>('.desk-quick-bar [aria-label="添加组件"]')
      const returnTarget = target?.isConnected && target.getClientRects().length ? target : fallback
      returnTarget?.focus()
    })

    /** 两页循环切换，Home/End 定位首尾；按键和鼠标共用同一个选中状态。 */
    const switchTabByKey = async (event: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      if (event.key === 'Home') activeTab.value = 'component'
      else if (event.key === 'End') activeTab.value = 'layout'
      else activeTab.value = activeTab.value === 'component' ? 'layout' : 'component'
      await nextTick()
      focusActiveTab()
    }

    /** 将 Tab 保持在当前编辑弹窗内，跳过隐藏页签和禁用控件。 */
    const keepFocusInside = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const panel = event.currentTarget as HTMLElement
      const controls = Array.from(panel.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]'
      )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0
        && getComputedStyle(el).visibility !== 'hidden')
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus()
      }
    }

    const materialMeta = computed(() => {
      const key = state.formData.material || 'Empty'
      const entry = MATERIAL_LIST_MAP[key]
      const visual = MATERIAL_VISUALS[key] || { icon: '▦', color: '#2563eb', bg: '#e6eeff' }
      return {
        name: entry ? t(entry.text) : key,
        icon: visual.icon,
        badgeStyle: {
          color: visual.color,
          backgroundColor: visual.bg
        }
      }
    })

    /** 编辑既有组件，或打开组件库交接来的完整添加草稿；两种入口均保留原值。 */
    const open = (_editId?: string, addDraft?: ComponentOptions) => {
      if (!dialogVisible.value && document.activeElement instanceof HTMLElement) {
        opener = document.activeElement
      }
      dialogVisible.value = true
      activeTab.value = 'component'
      if (_editId) {
        const _getSetting = store.getComponentSetting(_editId)
        state.formData = clone(_getSetting)
        state.formData.componentSetting = {
          ...Setting[state.formData.material].formData,
          ...JSON.parse(JSON.stringify(_getSetting.componentSetting))
        }
        editId.value = _editId
        updateComponentSetting(true)
      } else if (addDraft) {
        editId.value = ''
        state.formData = clone(addDraft)
        updateComponentSetting(true)
      } else {
        editId.value = ''
        state.formData = {
          ...JSON.parse(JSON.stringify(DEFAULT_SETTING)),
          boxShadow: store.global.background.includes('url') ? '' : DEFAULT_SETTING.boxShadow
        }
        updateComponentSetting()
      }
    }

    const close = () => {
      dialogVisible.value = false
    }

    const updateComponentSetting = (justFormOnly = false) => {
      if (!justFormOnly) {
        state.formData.componentSetting = JSON.parse(
          JSON.stringify(Setting[state.formData.material].formData)
        )
      }
      state.componentFormConf = clone(
        typeof Setting[state.formData.material].formConf === 'function'
          ? (Setting[state.formData.material].formConf as any)(state.formData.componentSetting)
          : Setting[state.formData.material].formConf
      )
    }

    const submit = () => {
      const isEditing = !!editId.value
      if (isEditing) {
        store.editComponent({
          ...state.formData,
          i: editId.value
        })
      } else {
        store.addComponent({
          ...state.formData,
          i: uid()
        })
      }
      close()
      state.formData = {
        ...JSON.parse(JSON.stringify(DEFAULT_SETTING)),
        boxShadow: store.global.background.includes('http') ? '' : DEFAULT_SETTING.boxShadow
      }
      updateComponentSetting()
      if (!isEditing && store.isLock) {
        store.updateIsLock(false)
        ElNotification({
          position: 'bottom-right',
          title: t('提示'),
          type: 'success',
          message: t('已自动进入编辑模式，编辑模式可进行组件拖拽与右键菜单配置')
        })
      }
    }

    // 只在用户主动切换定位时采用原默认尺寸；载入固定组件或草稿不重置。
    const resetSizeForPosition = () => {
      if (editId.value) return
      if (state.formData.position === 1) {
        state.formData.w = 6
        state.formData.h = 2
      } else {
        state.formData.w = 200
        state.formData.h = 200
      }
    }

    const affixX = computed(() =>
      [1, 3].includes(state.formData.affixInfo.mode) ? 'LEFT' : 'RIGHT'
    )
    const affixY = computed(() =>
      [1, 2].includes(state.formData.affixInfo.mode) ? 'TOP' : 'BOTTOM'
    )
    const handleResetAffix = () => {
      state.formData.affixInfo.x = DEFAULT_SETTING.affixInfo?.x
      state.formData.affixInfo.y = DEFAULT_SETTING.affixInfo?.y
    }

    const updateDefaultSetting = () => {
      if (state.formData.material === 'Search') {
        state.formData.zIndex = 99
      } else {
        state.formData.zIndex = 10
      }
    }

    return {
      form,
      activeTab,
      editorTabs,
      switchTabByKey,
      keepFocusInside,
      isLayoutLocked,
      state,
      materialMeta,
      submit,
      open,
      close,
      editId,
      affixX,
      affixY,
      handleResetAffix,
      resetSizeForPosition,
      updateComponentSetting,
      updateDefaultSetting,
      dialogVisible
    }
  }
})
</script>

<style lang="scss" scoped>
.editor-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.editor-subtitle {
  font-size: 13px;
  font-weight: 500;
  color: #64748b;
  line-height: 1.3;
}

.editor-material-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.editor-material-badge {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.editor-material-glyph {
  font-size: 16px;
  line-height: 1;
}

.editor-material-name {
  font-size: 20px;
  font-weight: 700;
  color: #1c2943;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.editor-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.editor-tabs {
  display: flex;
  align-items: center;
  gap: 28px;
  margin: 16px 28px 0;
  border-bottom: 1px solid var(--desk-editor-rule);
  flex-shrink: 0;
}

.editor-tab {
  position: relative;
  padding: 0 0 11px;
  border: none;
  background: transparent;
  font-size: 15px;
  font-weight: 500;
  color: #475569;
  cursor: pointer;
  transition: color 0.16s ease;

  &:hover {
    color: #0f172a;
  }

  &:focus-visible {
    outline: 2px solid var(--desk-editor-tab);
    outline-offset: 4px;
    border-radius: 3px;
  }

  &.active {
    color: var(--desk-editor-tab);
    font-weight: 600;

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -1px;
      height: 2.5px;
      border-radius: 2px;
      background: var(--desk-editor-tab);
    }
  }
}

.editor-tab-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 22px 28px 16px;
}

.editor-section-title {
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.4;
  margin-bottom: 16px;
}

.editor-section-divider {
  height: 1px;
  background: var(--desk-editor-rule);
  margin: 22px 0;
}

.editor-section-fields {
  padding-left: 12px;
}

.inline-control {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;

  &.full-width {
    width: 100%;
    flex-wrap: nowrap;
  }
}

.unit-text {
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}

.fixed-pos-control {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.fixed-offsets {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.offset-label {
  width: 56px;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}

.bg-control-stack {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.editor-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 28px 22px;
}

@media (min-width: 1050px) {
  .editor-header { gap: 10px; }
  .editor-subtitle { font-size: 20px; font-weight: 600; color: #475569; }
  .editor-material-row { gap: 18px; }
  .editor-material-badge { width: 49px; height: 49px; border-radius: 12px; }
  .editor-material-badge svg { width: 32px; height: 32px; }
  .editor-material-glyph { font-size: 23px; }
  .editor-material-name { font-size: 32px; }
  .editor-tabs { gap: 25px; margin: 42px 30px 0; }
  .editor-tab {
    min-width: 132px;
    padding: 0 12px 16px;
    font-size: 21px;
    font-weight: 600;
  }
  .editor-tab.active::after { height: 3px; }
  .editor-tab-panel { padding: 31px 36px 26px; }
  .editor-section-title { font-size: 25px; margin-bottom: 18px; }
  .editor-section-divider { margin: 29px 0; }
  .editor-section-fields { padding-left: 22px; }
  .editor-footer { gap: 14px; padding: 23px 28px 28px; }
}

@media screen and (max-width: 600px) {
  .editor-tabs {
    margin: 14px 18px 0;
    gap: 22px;
  }

  .editor-tab-panel {
    padding: 18px 18px 14px;
  }

  .editor-section-fields {
    padding-left: 0;
  }

  .editor-footer {
    padding: 12px 18px 18px;
  }
}
</style>
