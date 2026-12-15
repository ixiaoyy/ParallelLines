<template>
  <div
    v-if="windowWidth > 0 && !isCompactViewport"
    class="grid-wrapper"
    :style="`width: ${windowWidth}px;`"
  >
    <grid-layout
      v-model:layout="list"
      :col-num="12"
      :row-height="rowHeight"
      :margin="[global.gutter, global.gutter]"
      :is-draggable="!isLock"
      :is-resizable="!isLock"
      :use-css-transforms="false"
      @layout-updated="handleLayoutListUpdated"
    >
      <grid-item
        v-for="item in list"
        :id="item.customId || undefined"
        :key="item.i"
        :class="[`grid-item-${item.material}`]"
        :x="item.x"
        :y="item.y"
        :w="item.w"
        :h="item.h"
        :i="item.i"
        :is-draggable="item.material === 'WorldWindow' ? false : null"
        :is-resizable="item.material === 'WorldWindow' ? false : null"
        :style="[{ 'z-index': item.zIndex || 1 }, gridWorldWindowPreview(item)]"
      >
        <div
          v-if="!item.refresh"
          v-mouse-menu="{ disabled: skipWidgetMenu, params: item, menuList: isLock ? lockedMenuList : menuList, iconType: 'vnode-icon' }"
          class="item-content has-card-edit"
          :data-companion-origin="item.i"
          :class="!isLock && 'show-outline-1'"
          :style="{
            boxShadow: item.boxShadow,
            borderRadius: item.borderRadius + 'px',
            userSelect: item.actionSetting && item.actionSetting.actionType === 1 ? 'none' : 'auto',
            cursor:
              item.actionSetting && item.actionSetting.actionType === 1 ? 'pointer' : 'default'
          }"
        >
          <div
            class="bg"
            :style="{
              background: item.background,
              borderRadius: item.borderRadius + 'px',
              filter: item.background.includes('url') && item.backgroundFilter,
              backdropFilter: !item.background.includes('url') && item.backdropFilter
            }"
          />
          <DeskCardActions
            v-if="item.material !== 'WorldWindow' || !isLock"
            :locked="isLock"
            :label="getMaterialLabel(item.material)"
            @edit="editCompactItem(item)"
            @remove="deleteCompactItem(item)"
          />
          <span v-if="companionTargets[item.i]" class="companion-origin-note" :style="{ minHeight: companionTargets[item.i].dataset.originHeight }">随行中</span>
          <!-- 旧栅格窗景直接拖动或缩放；松手才转成自由摆放，不打断正在进行的指针捕获。 -->
          <template v-if="item.material === 'WorldWindow' && !isLock && !companionTargets[item.i]">
            <button type="button" class="world-move" aria-label="移动播放器" title="按住画面即可移动（也可用方向键）" @pointerdown.stop.prevent="startWorldWindowDrag($event, item, false)" @keydown="nudgeWorldWindow($event, item, false)"><span class="world-grip" aria-hidden="true">⋮⋮</span></button>
            <button type="button" class="world-center" aria-label="水平居中" title="水平居中" @click.stop="centerWorldWindow($event, item)">居中</button>
            <button type="button" class="world-resize" aria-label="调整播放器大小" title="拖动缩放（也可用方向键）" @pointerdown.stop.prevent="startWorldWindowDrag($event, item, true)" @keydown="nudgeWorldWindow($event, item, true)">◢</button>
          </template>
          <div :ref="outletRef(item.i, 'wide')" class="widget-outlet" />
        </div>
      </grid-item>
    </grid-layout>
  </div>
  <!-- 中窄屏 / 分屏 / 移动端自动切为流式自适应排版，彻底杜绝重叠与截断 -->
  <div v-else-if="windowWidth > 0" class="compact-flow-wrapper">
    <template v-for="(item, idx) in sortedList" :key="item.i">
      <div :id="item.customId || undefined" class="compact-flow-item" :class="`grid-item-${item.material}`">
          <DeskCardActions
            v-if="!item.refresh && (item.material !== 'WorldWindow' || !isLock)"
            compact
            :locked="isLock"
            :label="getMaterialLabel(item.material)"
            :can-move-up="idx > 0 && idx < list.length"
            :can-move-down="idx < list.length - 1"
            @move="moveCompactItem(item, $event)"
            @edit="editCompactItem(item)"
            @remove="deleteCompactItem(item)"
          />
          <div
            v-if="!item.refresh"
            v-mouse-menu="{ disabled: skipWidgetMenu, params: item, menuList: isLock ? lockedMenuList : menuList, iconType: 'vnode-icon' }"
            class="item-content"
            :data-companion-origin="item.i"
            :class="!isLock && 'show-outline-1'"
            :style="{
              boxShadow: item.boxShadow,
              borderRadius: item.borderRadius + 'px',
              userSelect: item.actionSetting && item.actionSetting.actionType === 1 ? 'none' : 'auto',
              cursor:
                item.actionSetting && item.actionSetting.actionType === 1 ? 'pointer' : 'default'
            }"
          >
            <div
              class="bg"
              :style="{
                background: item.background,
                borderRadius: item.borderRadius + 'px',
                filter: item.background.includes('url') && item.backgroundFilter,
                backdropFilter: !item.background.includes('url') && item.backdropFilter
              }"
            />
            <span v-if="companionTargets[item.i]" class="companion-origin-note" :style="{ minHeight: companionTargets[item.i].dataset.originHeight }">随行中</span>
            <div :ref="outletRef(item.i, 'compact')" class="widget-outlet" />
          </div>
        </div>
    </template>
  </div>
  <!-- Keep one widget instance per grid card; only its DOM destination changes. -->
  <div v-if="windowWidth > 0" hidden>
    <template v-for="item in outletItems" :key="item.i">
      <Teleport :to="widgetDestination(item.i) || 'body'" :disabled="!widgetDestination(item.i)">
        <component
          v-if="!item.refresh"
          :is="item.material"
          :element="item"
          :component-setting="item.componentSetting"
          v-on="item.i === 'pl-ai-search' ? { 'shortcut-footprint': updateSearchFootprint } : {}"
          @click="!companionTargets[item.i] && handleComponentClick(item, $event)"
        />
      </Teleport>
    </template>
  </div>
  <div class="affix-wrapper">
    <div
      v-for="element in affix"
      :id="element.customId || undefined"
      :key="element.i"
      v-to-control="{
        positionMode: element.affixInfo ? element.affixInfo.mode : 1,
        moveCursor: false,
        disabled: () => isLock || element.material === 'WorldWindow',
        arrowOptions: {
          lineColor: '#9a98c3',
          size: 12,
          padding: 8
        }
      }"
      class="affix-item"
      :class="[!isLock && 'show-outline-2', (isToControlFinishedInit || element.material === 'WorldWindow') && 'finished-init', { 'affix-world-window': element.material === 'WorldWindow' }]"
      :style="element.material === 'WorldWindow' ? worldWindowPosition(element) : {
        width: `${element.w}px`,
        height: `${element.h}px`,
        zIndex: element.zIndex || 2,
        ...(element.affixInfo ? computedPosition(element.affixInfo) : {})
      }"
      @todragend="handleAffixDragend($event, element)"
      @tocontrolend="handleAffixDragend($event, element)"
      @todraginit="handleToControlInit"
    >
      <div
        v-if="!element.refresh"
        v-mouse-menu="{ disabled: skipWidgetMenu, params: element, menuList: isLock ? lockedMenuList : menuList, iconType: 'vnode-icon' }"
        class="affix-item-content has-card-edit"
        :data-companion-origin="element.i"
        :style="{
          boxShadow: element.boxShadow,
          borderRadius: element.borderRadius + 'px',
          userSelect:
            element.actionSetting && element.actionSetting.actionType === 1 ? 'none' : 'auto',
          cursor:
            element.actionSetting && element.actionSetting.actionType === 1 ? 'pointer' : 'default'
        }"
      >
        <div
          class="bg"
          :style="{
            background: element.background,
            borderRadius: element.borderRadius + 'px',
            filter: element.background.includes('url') ? element.backgroundFilter : '',
            backdropFilter: !element.background.includes('url') ? element.backdropFilter : ''
          }"
        />
        <DeskCardActions
          v-if="element.material !== 'WorldWindow' || !isLock"
          :locked="isLock"
          :label="getMaterialLabel(element.material)"
          @edit="editCompactItem(element)"
          @remove="deleteCompactItem(element)"
        />
        <span v-if="companionTargets[element.i]" class="companion-origin-note" :style="{ minHeight: companionTargets[element.i].dataset.originHeight }">随行中</span>
        <!-- 自由摆放只在编辑时提供手柄，播放区域不接管拖动。 -->
        <template v-if="element.material === 'WorldWindow' && !isLock && !companionTargets[element.i]">
          <button type="button" class="world-move" aria-label="移动播放器" title="按住画面即可移动（也可用方向键）" @pointerdown.stop.prevent="startWorldWindowDrag($event, element, false)" @keydown="nudgeWorldWindow($event, element, false)"><span class="world-grip" aria-hidden="true">⋮⋮</span></button>
          <button type="button" class="world-center" aria-label="水平居中" title="水平居中" @click.stop="centerWorldWindow($event, element)">居中</button>
          <button type="button" class="world-resize" aria-label="调整播放器大小" title="拖动缩放（也可用方向键）" @pointerdown.stop.prevent="startWorldWindowDrag($event, element, true)" @keydown="nudgeWorldWindow($event, element, true)">◢</button>
        </template>
        <Teleport :to="companionTargets?.[element.i] || 'body'" :disabled="!companionTargets?.[element.i]">
          <component
            :is="element.material"
            :element="element"
            :component-setting="element.componentSetting"
            @click="!companionTargets?.[element.i] && handleComponentClick(element, $event)"
          />
        </Teleport>
      </div>
    </div>
  </div>
  <ActionConfig ref="actionConfig" />
  <ActionPopover
    ref="actionPopover"
    :close-on-click-outside="!(actionSetting?.actionType === 1 && actionSetting?.actionClickType === 1 && actionSetting?.actionClickValue?.direction === 0)"
  >
    <div
      v-if="actionElement && actionSetting && actionSetting?.actionType === 1 && actionSetting?.actionClickType === 1"
      class="action-popover-wrapper"
      :style="{
        borderRadius: actionSetting.actionClickValue.borderRadius + 'px',
        boxShadow: actionSetting.actionClickValue.boxShadow
      }"
    >
      <div
        class="bg"
        :style="{
          background: actionSetting.actionClickValue.background,
          filter: actionSetting.actionClickValue.background.includes('url') ? actionSetting.actionClickValue.backgroundFilter : 'none',
          backdropFilter: !actionSetting.actionClickValue.background.includes('url') ? actionSetting.actionClickValue.backdropFilter : ''
        }"
      />
      <component
        :is="actionSetting.actionClickValue.material"
        :element="actionElement"
        :component-setting="actionSetting.actionClickValue.componentSetting"
        is-action
      />
    </div>
  </ActionPopover>
  <Confirm ref="confirmRef" />
</template>

<script lang="ts">
import DeskCardActions from './DeskCardActions.vue'
import {
  defineComponent,
  ref,
  shallowReactive,
  computed,
  defineAsyncComponent,
  nextTick,
  onMounted,
  watchEffect,
  h
} from 'vue'
import { useStore } from '@/store'
import { ToControlDirective } from '@howdyjs/to-control'
import MouseMenuDirective from '@/plugins/mouse-menu'
import useScreenMode from '@/hooks/useScreenMode'
import Loading from '@/components/Tools/Loading.vue'
import Icon from '@/components/Tools/Icon.vue'
import { useI18n } from 'vue-i18n'
import { ElNotification } from 'element-plus'
import { uid } from '@/utils'
import { MATERIAL_LIST_MAP } from '@/constanst'
import { isAllowedMaterial, sanitizeComponent } from '@/parallellines/security'
import { useDeskCompanion } from '@/parallellines/components/useDeskCompanion'
export default defineComponent({
  name: 'Layout',
  components: {
    DeskCardActions,
    ActionConfig: defineAsyncComponent(() => import('@/components/ActionConfig.vue')),
    ActionPopover: defineAsyncComponent(() => import('@/components/Action/ActionPopover.vue')),
    Confirm: defineAsyncComponent(() => import('@/components/Tools/Confirm.vue')),
    Empty: defineAsyncComponent(() => import('@/materials/Empty/index.vue')),
    Clock: defineAsyncComponent(() => import('@/materials/Clock/index.vue')),
    SlackCountdown: defineAsyncComponent(() => import('@/parallellines/materials/SlackCountdown/index.vue')),
    EventCountdown: defineAsyncComponent(() => import('@/parallellines/materials/EventCountdown/index.vue')),
    AiSearch: defineAsyncComponent(() => import('@/parallellines/materials/AiSearch/index.vue')),
    WeatherCard: defineAsyncComponent(() => import('@/parallellines/materials/WeatherCard/index.vue')),
    AlarmTimer: defineAsyncComponent(() => import('@/parallellines/materials/AlarmTimer/index.vue')),
    DailyNonogram: defineAsyncComponent(() => import('@/parallellines/materials/DailyNonogram/index.vue')),
    WorldWindow: defineAsyncComponent(() => import('@/parallellines/materials/WorldWindow/index.vue')),
    GameLibrary: defineAsyncComponent(() => import('@/parallellines/materials/GameLibrary/index.vue')),
    CircleHot: defineAsyncComponent(() => import('@/parallellines/materials/CircleHot/index.vue')),
    TimestampConverter: defineAsyncComponent(() => import('@/parallellines/materials/TimestampConverter/index.vue')),
    JsonFormatter: defineAsyncComponent(() => import('@/parallellines/materials/JsonFormatter/index.vue')),
    HotBoard: defineAsyncComponent(() => import('@/parallellines/materials/HotBoard/index.vue')),
    QuickPlayGames: defineAsyncComponent(() => import('@/parallellines/materials/QuickPlayGames/index.vue')),
    Search: defineAsyncComponent(() => import('@/materials/Search/index.vue')),
    Collection: defineAsyncComponent(() => import('@/materials/Collection/index.vue')),
    CountDown: defineAsyncComponent(() => import('@/materials/CountDown/index.vue')),
    Day: defineAsyncComponent(() => import('@/materials/Day/index.vue')),
    TodoList: defineAsyncComponent({
      loader: () => import('@/materials/TodoList/index.vue'),
      loadingComponent: Loading
    }),
    Editor: defineAsyncComponent({
      loader: () => import('@/materials/Editor/index.vue'),
      loadingComponent: Loading
    }),
    Bookmark: defineAsyncComponent(() => import('@/materials/Bookmark/index.vue')),
  },
  directives: {
    MouseMenu: {
      ...MouseMenuDirective,
      updated: MouseMenuDirective.mounted
    },
    ToControl: ToControlDirective
  },
  emits: ['edit'],
  setup(_props, { emit }) {
    const { windowWidth, windowHeight } = useScreenMode()
    const { t } = useI18n()

    const actionConfig = ref()
    const actionPopover = ref()
    const confirmRef = ref()

    const store = useStore()
    const isLock = computed(() => store.isLock)
    const global = computed(() => store.global)

    const list = ref<any[]>([])
    watchEffect(() => {
      list.value = (store.list || []).filter((item: any) => isAllowedMaterial(item?.material))
    })

    const isCompactViewport = computed(() => windowWidth.value < 960)
    // 桌面固定的窗景在窄屏回到流式列表，保留桌面坐标，不参与栅格排序写入。
    const compactWindows = computed<ComponentOptions[]>(() => isCompactViewport.value
      ? (store.affix || []).filter(item => item.material === 'WorldWindow' && isAllowedMaterial(item.material)) : [])
    const outletItems = computed(() => [...list.value, ...compactWindows.value])
    const sortedList = computed(() => [
      ...[...list.value].sort((a, b) => (a.y - b.y) || (a.x - b.x)),
      ...compactWindows.value,
    ])

    const getMaterialLabel = (material: string) =>
      MATERIAL_LIST_MAP[material]?.text || material

    const editCompactItem = (item: ComponentOptions) => {
      emit('edit', item.i)
    }

    const skipWidgetMenu = (_item: ComponentOptions, target: EventTarget | null, _element: HTMLElement, event?: MouseEvent) => {
      if (!isLock.value) return false
      if (!(target instanceof Element) || event?.ctrlKey || event?.metaKey || event?.shiftKey || event?.altKey) return true
      const controls = 'a, button, input, textarea, select, label, summary, audio, video, canvas, [tabindex], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="textbox"], [role="menuitem"], [data-desk-native-context]'
      return !!target.closest(controls) || window.getSelection()?.isCollapsed === false
    }

    const deleteCompactItem = async (item: ComponentOptions) => {
      try {
        await confirmRef.value.confirm(`❗ ${t('确定删除吗')}?`, { height: 150 })
        store.deleteComponent(item)
      } catch {
        // 用户取消
      }
    }

    const moveCompactItem = (item: ComponentOptions, delta: -1 | 1) => {
      const ordered = sortedList.value.slice(0, list.value.length)
      const index = ordered.findIndex((entry) => entry.i === item.i)
      const targetIndex = index + delta
      if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length) return
      const [moved] = ordered.splice(index, 1)
      ordered.splice(targetIndex, 0, moved)
      let cursorY = 0
      const updated = ordered.map((entry) => {
        const next = { ...entry, y: cursorY }
        cursorY += Math.max(1, Number(entry.h) || 4)
        return next
      })
      store.updateList(updated)
    }

    const actionElement = computed(() => store.actionElement)
    const actionSetting = computed(() => actionElement.value?.actionSetting)

    const searchFootprint = ref(0)
    /** 记录默认搜索组件的实际内容高度；切回桌面栅格时即使内容同宽也能复用。 */
    function updateSearchFootprint(height: number) {
      if (!companionTargets.value['pl-ai-search']) searchFootprint.value = height
    }
    const rowHeight = computed(() => {
      const h = windowHeight.value / 27
      const base = Math.min(40, Math.max(20, h))
      const search = list.value.find(item => item.i === 'pl-ai-search' && item.material === 'AiSearch')
      const links = list.value.find(item => item.i === 'pl-links' && item.material === 'Bookmark')
      // 仅默认相邻的两块共享高度下限，不写回组件坐标或约束自定义布局。
      if (!searchFootprint.value || search?.h !== 4 || !links || links.y !== search.y + search.h
        || links.x !== search.x || links.w !== search.w || companionTargets.value['pl-ai-search']) return base
      return Math.max(base, (searchFootprint.value + 12) / search.h - global.value.gutter)
    })

    const { companionTargets, toggleCompanion, reconcileCompanion } = useDeskCompanion()
    watchEffect(() => reconcileCompanion([...store.list, ...store.affix].map(item => item.i)))
    type OutletMode = 'wide' | 'compact'
    const outlets = {
      wide: shallowReactive(new Map<string, HTMLElement>()),
      compact: shallowReactive(new Map<string, HTMLElement>()),
    }
    const outletRefs = {
      wide: new Map<string, (element: unknown) => void>(),
      compact: new Map<string, (element: unknown) => void>(),
    }
    function outletRef(id: string, mode: OutletMode) {
      const known = outletRefs[mode].get(id)
      if (known) return known
      const update = (element: unknown) => {
        if (element instanceof HTMLElement) outlets[mode].set(id, element)
        else {
          outlets[mode].delete(id)
          outletRefs[mode].delete(id)
        }
      }
      outletRefs[mode].set(id, update)
      return update
    }
    function widgetDestination(id: string) {
      return companionTargets.value[id] || outlets[isCompactViewport.value ? 'compact' : 'wide'].get(id)
    }
    const companionMenuItem = {
      label: (item: ComponentOptions) => companionTargets.value[item.i] ? '从随行窗放回' : '随行',
      fn: (item: ComponentOptions) => toggleCompanion(item, getMaterialLabel(item.material)),
    }
    const menuList = ref([
      {
        label: (params: ComponentOptions) => `# ${params.material}`,
        customClass: 'title'
      },
      {
        label: () => t('组件编辑'),
        fn: (params: ComponentOptions) => {
          emit('edit', params.i)
        },
        icon: h(Icon, { name: 'edit-box', size: 18 })
      },
      companionMenuItem,
      {
        label: () => t('交互配置') as string,
        hidden: (params: ComponentOptions) =>
          !['Empty', 'Clock', 'Verse', 'CountDown', 'Weather'].includes(params.material),
        fn: (params: ComponentOptions) => {
          actionConfig.value.open(params)
        },
        icon: h(Icon, { name: 'equalizer', size: 18 })
      },
      {
        label: () => t('刷新组件'),
        fn: async (params: ComponentOptions & { refresh?: boolean }) => {
          params.refresh = true
          await nextTick()
          params.refresh = false
        },
        icon: h(Icon, { name: 'refresh', size: 18 })
      },
      {
        label: () => t('锁定'),
        fn: () => {
          store.updateIsLock(true)
        },
        icon: h(Icon, { name: 'lock', size: 18 })
      },
      {
        line: true
      },
      {
        label: () => t('复制'),
        fn: async (params: ComponentOptions) => {
          try {
            await navigator.clipboard.writeText(JSON.stringify(params, null, 2))
          } catch (e) {
            ElNotification({ title: t('复制异常'), type: 'error', message: t('请检查权限授权')})
            console.error(e)
          }
        },
        icon: h(Icon, { name: 'copy', size: 18 })
      },
      {
        label: () => t('粘贴'),
        fn: async () => {
          try {
            const res = await navigator.clipboard.readText()
            const componentData = sanitizeComponent(JSON.parse(res))
            if (componentData && componentData.componentSetting) {
              // Fixed模式的组件粘贴时更改下位置防止重叠看不出来
              if (componentData.position === 2) {
                componentData.affixInfo.x = componentData.affixInfo?.x + 20
                componentData.affixInfo.y = componentData.affixInfo?.y + 20
              }
              store.addComponent({ ...componentData, i: uid() })
            } else {
              throw new Error('不受支持或非法的组件数据')
            }
          } catch (e) {
            ElNotification({ title: t('粘贴异常'), type: 'error', message: t('请检查权限授权或复制的数据是否正确')})
            console.error(e)
          }
        },
        icon: h(Icon, { name: 'clipboard', size: 18 })
      },
      {
        line: true
      },
      {
        label: () => t('删除'),
        fn: async (params: ComponentOptions) => {
          try {
            await confirmRef.value.confirm(`❗ ${t('确定删除吗')}?`, { height: 150 })
            store.deleteComponent(params)
          } catch {
            //
          }
        },
        icon: h(Icon, { name: 'delete', size: 18 }),
        customClass: 'delete'
      }
    ])

    const lockedMenuList = computed(() => menuList.value.slice(0, 3))

    const affix = computed(() =>
      (store.affix || []).filter((item: any) => isAllowedMaterial(item?.material)
        && (!isCompactViewport.value || item.material !== 'WorldWindow'))
    )
    const computedPosition = ({ mode, x, y }: AffixInfo) => {
      const result = {
        top: 'auto',
        left: 'auto',
        bottom: 'auto',
        right: 'auto'
      }
      if ([1, 2].includes(mode)) {
        result.top = y + 'px'
      } else {
        result.bottom = y + 'px'
      }
      if ([1, 3].includes(mode)) {
        result.left = x + 'px'
      } else {
        result.right = x + 'px'
      }
      return result
    }

    const handleAffixDragend = ($event: any, element: ComponentOptions) => {
      const mode = element.affixInfo?.mode || 1
      const { left, top, bottom, right, width, height } = $event
      const rectInfo = {
        i: element.i,
        x: [1, 3].includes(mode) ? left : right,
        y: [1, 2].includes(mode) ? top : bottom,
        w: width,
        h: height
      }
      store.editAffixRectInfo(rectInfo)
    }

    // 固定播放器复用原有像素尺寸和锚点。窗口缩小时只约束显示位置，不覆盖已保存的位置。
    type WorldRect = { x: number; y: number; w: number; h: number }
    const dragPreview = ref<{ i: string; rect: WorldRect; gridOrigin?: WorldRect }>()
    const boundWorldRect = ({ x, y, w, h }: WorldRect): WorldRect => {
      const width = Math.min(windowWidth.value, Math.max(240, w))
      const height = Math.min(windowHeight.value, Math.max(135, h))
      return {
        x: Math.min(Math.max(0, x), windowWidth.value - width),
        y: Math.min(Math.max(0, y), windowHeight.value - height),
        w: width,
        h: height
      }
    }

    // 用实际视口计算水平中点，避免桌面栅格预留的间距把窗景带偏。
    const centeredWorldX = (width: number) => Math.max(0, Math.round((document.documentElement.clientWidth - width) / 2))

    /** 以旧卡片当前屏幕位置为起点，避免首次拖动或居中时跳回初始位置。 */
    const gridWorldWindowRect = (handle: HTMLElement): WorldRect | undefined => {
      const anchor = handle.closest('.item-content')
      if (!anchor) return
      const { left, top, width, height } = anchor.getBoundingClientRect()
      return { x: Math.round(left), y: Math.round(top), w: Math.round(width), h: Math.round(height) }
    }

    /** 保留旧卡 ID、图源和配置，只在用户实际移动、缩放或居中后切成自由摆放。 */
    const detachWorldWindow = (item: ComponentOptions, rect: WorldRect) => {
      if (!item.i || !store.list.some(entry => entry.i === item.i)) return
      const next = {
        ...item,
        position: 2,
        w: rect.w,
        h: rect.h,
        affixInfo: { mode: 1, x: rect.x, y: rect.y },
      }
      // 同次更新两个列表，避免本地持久化或云同步看到中间状态。
      store.$patch(() => {
        store.updateList(store.list.filter(entry => entry.i !== item.i))
        store.updateAffix([...store.affix, next])
      })
    }

    const worldWindowRect = (item: ComponentOptions) => {
      const { mode, x, y } = item.affixInfo || { mode: 1, x: 0, y: 0 }
      return boundWorldRect({
        x: [1, 3].includes(mode) ? x : windowWidth.value - x - item.w,
        y: [1, 2].includes(mode) ? y : windowHeight.value - y - item.h,
        w: item.w, h: item.h
      })
    }

    /** 固定窗景只改横向锚点和偏移，保留纵向锚点及原始尺寸。 */
    const centerWorldWindow = (event: MouseEvent, item: ComponentOptions) => {
      if (isLock.value || isCompactViewport.value || dragPreview.value) return
      if (item.position === 1) {
        const origin = gridWorldWindowRect(event.currentTarget as HTMLElement)
        if (origin) {
          const rect = boundWorldRect(origin)
          detachWorldWindow(item, { ...rect, x: centeredWorldX(rect.w) })
        }
        return
      }
      const { mode, y } = item.affixInfo || { mode: 1, y: 0 }
      item.affixInfo = {
        mode: [1, 2].includes(mode) ? 1 : 3,
        x: centeredWorldX(worldWindowRect(item).w),
        y,
      }
    }

    /** 用现有网格 DOM 预览移动和缩放，不在拖动中修改布局或重建播放器。 */
    const gridWorldWindowPreview = (item: ComponentOptions) => {
      const preview = dragPreview.value
      if (!preview?.gridOrigin || preview.i !== item.i) return
      const { rect, gridOrigin } = preview
      return {
        transform: `translate(${rect.x - gridOrigin.x}px, ${rect.y - gridOrigin.y}px)`,
        width: rect.w + 'px',
        height: rect.h + 'px',
        zIndex: 10000,
        transition: 'none',
      }
    }

    const worldWindowPosition = (item: ComponentOptions) => {
      const preview = dragPreview.value
      const rect = preview && preview.i === item.i ? preview.rect : worldWindowRect(item)
      return { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px', zIndex: item.zIndex || 2 }
    }

    const changeWorldRect = (start: WorldRect, dx: number, dy: number, resize: boolean) => boundWorldRect(resize
      ? { ...start, w: Math.min(start.w + dx, windowWidth.value - start.x), h: Math.min(start.h + dy, windowHeight.value - start.y) }
      : { ...start, x: start.x + dx, y: start.y + dy })

    const saveWorldRect = (item: ComponentOptions, rect: WorldRect) => {
      if (item.position === 1) {
        detachWorldWindow(item, rect)
        return
      }
      // 拖动完成后一次性写回既有配置，坐标为 0（贴边）也必须保存。
      item.w = rect.w
      item.h = rect.h
      item.affixInfo = { mode: 1, x: rect.x, y: rect.y }
    }

    const startWorldWindowDrag = (event: PointerEvent, item: ComponentOptions, resize: boolean) => {
      const id = item.i
      if (!id || isLock.value || !event.isPrimary || event.button !== 0 || dragPreview.value) return
      const handle = event.currentTarget as HTMLButtonElement
      const gridOrigin = item.position === 1 ? gridWorldWindowRect(handle) : undefined
      if (item.position === 1 && !gridOrigin) return
      const start = gridOrigin || worldWindowRect(item)
      const pointer = event.pointerId
      handle.focus({ preventScroll: true })
      handle.setPointerCapture(pointer)
      dragPreview.value = { i: id, rect: start, gridOrigin }

      const changedRect = (next: PointerEvent) => {
        const dx = next.clientX - event.clientX
        const dy = next.clientY - event.clientY
        // 单击或轻微抖动不应修改布局，也不应把旧卡切换为固定卡。
        return Math.hypot(dx, dy) >= 3 ? changeWorldRect(start, dx, dy, resize) : start
      }
      const move = (next: PointerEvent) => {
        if (next.pointerId !== pointer) return
        dragPreview.value = { i: id, rect: changedRect(next), gridOrigin }
      }
      const finish = (end: PointerEvent) => {
        if (end.pointerId !== pointer) return
        if (end.type === 'pointerup' && !isLock.value && dragPreview.value?.i === id) {
          const rect = changedRect(end)
          if (rect !== start) saveWorldRect(item, rect)
        }
        dragPreview.value = undefined
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', finish)
        handle.removeEventListener('lostpointercapture', finish)
      }
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', finish)
      handle.addEventListener('lostpointercapture', finish)
    }

    const nudgeWorldWindow = (event: KeyboardEvent, item: ComponentOptions, resize: boolean) => {
      if (isLock.value || dragPreview.value || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      const step = event.shiftKey ? 16 : 2
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
      const start = item.position === 1
        ? gridWorldWindowRect(event.currentTarget as HTMLElement)
        : worldWindowRect(item)
      if (start) saveWorldRect(item, changeWorldRect(start, dx, dy, resize))
    }

    const handleComponentClick = (component: ComponentOptions, $event: MouseEvent) => {
      if (isLock.value && component.actionSetting && component.actionSetting.actionType === 1) {
        if (component.actionSetting.actionClickType === 1) {
          store.updateActionElement(component)
          actionPopover.value.toggle(component, $event.target)
        } else if (component.actionSetting.actionClickType === 2) {
          const url = component.actionSetting.actionClickValue.url
          window.open(url)
        }
      }
    }

    onMounted(() => {
      try {
        const layoutReady = new CustomEvent('layoutReady')
        window.dispatchEvent(layoutReady)
      } catch {
        //
      }
    })

    const handleLayoutListUpdated = (items: ComponentOptions[]) => {
      // 栅格会回传同一批响应式记录；原地变更已进入 store，重复回写会触发栅格再次更新。
      if (items.length === store.list.length && items.every((item, index) => item === store.list[index])) return
      store.updateList(items)
    }

    const isToControlFinishedInit = ref(false)
    const handleToControlInit = () => {
      if (!isToControlFinishedInit.value) isToControlFinishedInit.value = true
    }

    return {
      windowWidth,
      rowHeight,
      updateSearchFootprint,
      list,
      outletItems,
      isCompactViewport,
      sortedList,
      getMaterialLabel,
      editCompactItem,
      skipWidgetMenu,
      companionTargets,
      outletRef,
      widgetDestination,
      lockedMenuList,
      deleteCompactItem,
      moveCompactItem,
      isLock,
      global,
      menuList,
      actionConfig,
      actionPopover,
      actionElement,
      actionSetting,
      confirmRef,
      affix,
      isToControlFinishedInit,
      computedPosition,
      handleAffixDragend,
      worldWindowPosition,
      gridWorldWindowPreview,
      centerWorldWindow,
      startWorldWindowDrag,
      nudgeWorldWindow,
      handleComponentClick,
      handleLayoutListUpdated,
      handleToControlInit
    }
  }
})
</script>
<style lang="scss" scoped>
.grid-wrapper {
  zoom: 1;
  &:after {
    content: '';
    clear: both;
    display: table;
    height: 0;
  }
  .item-content {
    width: 100%;
    height: 100%;
    position: relative;
    .bg {
      position: absolute;
      width: 100%;
      height: 100%;
      left: 0;
      top: 0;
      z-index: 0;
      background-size: cover;
      pointer-events: none;
    }
    > :not(.bg, .card-edit-bar) {
      position: relative;
      z-index: 1;
    }
  }
}
.compact-flow-wrapper {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 66px 14px 96px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.compact-flow-item {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;

  .item-content {
    width: 100%;
    position: relative;
    box-sizing: border-box;

    .bg {
      position: absolute;
      inset: 0;
      z-index: 0;
      background-size: cover;
      pointer-events: none;
    }

    > :not(.bg, .card-edit-bar) {
      position: relative;
      z-index: 1;
    }
  }
}
.widget-outlet { display: contents; }
.widget-outlet > :deep(*) { position: relative; z-index: 1; }
.companion-origin-note { display: grid; place-items: center; color: #f1f5f9; padding: 8px; }
.flip-list-move {
  transition: transform 0.4s;
}
.affix-wrapper {
  .affix-item {
    position: fixed;
    transition: none !important;
    opacity: 0;
    .affix-item-content {
      width: 100%;
      height: 100%;
      position: relative;
      .bg {
        position: absolute;
        width: 100%;
        height: 100%;
        left: 0;
        top: 0;
        z-index: 0;
        background-size: cover;
        pointer-events: none;
      }
      > :not(.bg, .card-edit-bar) {
        position: relative;
        z-index: 1;
      }
    }
    &.finished-init {
      opacity: 1;
    }
  }
}
.action-popover-wrapper {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  .bg {
    position: absolute;
    width: 100%;
    height: 100%;
    left: 0;
    top: 0;
    background-size: cover;
  }
}
.show-outline-1 {
  outline: 2px dashed $color-primary;
  user-select: none;
}
.show-outline-2 {
  outline: 2px dashed $color-warning;
  user-select: none;
  cursor: move;
}

// 只移除窗景自身的外壳；其他卡片与桌面背景仍由原主题控制。
.grid-item-WorldWindow .item-content,
.affix-world-window .affix-item-content {
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  overflow: visible;
  background: transparent;

  &::after,
  > .bg { display: none; }
}

.grid-wrapper .grid-item-WorldWindow .has-card-edit,
.affix-world-window .has-card-edit {
  display: block;
  > .card-edit-bar {
    position: absolute;
    inset: 0 auto auto 0;
    height: 32px;
    padding: 0;
    background: transparent;
  }
}

.grid-wrapper .grid-item-WorldWindow .item-content > :is(.world-move, .world-resize, .world-center),
.affix-wrapper .affix-world-window .affix-item-content > :is(.world-move, .world-resize, .world-center) {
  position: absolute;
  z-index: 5;
  display: grid;
  place-items: center;
  width: 32px;
  height: 28px;
  border: 0;
  border-radius: 5px;
  color: white;
  background: rgb(16 18 22 / .76);
  touch-action: none;
}

// 编辑时整个画面都可抓取，覆盖 iframe 的鼠标区；编辑按钮仍在拖动层上方。
.grid-wrapper .grid-item-WorldWindow .item-content > .world-move,
.affix-wrapper .affix-world-window .affix-item-content > .world-move {
  inset: 0;
  z-index: 3;
  width: 100%;
  height: 100%;
  padding: 0;
  border-radius: 0;
  background: transparent;
  cursor: grab;

  &:active { cursor: grabbing; }
  &:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
}

.world-grip {
  position: absolute;
  top: 3px;
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  place-items: center;
  width: 32px;
  height: 28px;
  border-radius: 5px;
  background: rgb(16 18 22 / .76);
  pointer-events: none;
}

.grid-wrapper .grid-item-WorldWindow .item-content > .world-center,
.affix-wrapper .affix-world-window .affix-item-content > .world-center {
  top: 36px;
  left: 3px;
  width: auto;
  padding: 0 9px;
  white-space: nowrap;
  cursor: pointer;
  font-size: 12px;
}

.world-resize { bottom: 3px; right: 3px; cursor: nwse-resize; }

.compact-flow-item.grid-item-WorldWindow .item-content { aspect-ratio: 16 / 9; }

@media (any-pointer: coarse) {
  .grid-wrapper .grid-item-WorldWindow .item-content > .world-center,
  .affix-wrapper .affix-world-window .affix-item-content > .world-center { top: 48px; }
}

// 固定尺寸的卡片把工具栏放在独立网格行；挂载点仍保留，切屏和随行时不重建组件。
.has-card-edit {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: min(36px, 55%) minmax(0, 1fr);
  box-sizing: border-box;

  > .card-edit-bar {
    grid-row: 1;
    border-radius: inherit;
    border-bottom-right-radius: 0;
    border-bottom-left-radius: 0;
    z-index: 4;
  }

  > :not(.bg, .card-edit-bar),
  > .widget-outlet > :deep(*) {
    grid-area: 2 / 1;
    min-height: 0;
  }
}

@media (any-pointer: coarse) {
  .has-card-edit { grid-template-rows: min(46px, 55%) minmax(0, 1fr); }
}
</style>
<style>
.vue-grid-item > .vue-resizable-handle {
  width: 24px !important;
  height: 24px !important;
  background: url('data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBzdGFuZGFsb25lPSJubyI/PjwhRE9DVFlQRSBzdmcgUFVCTElDICItLy9XM0MvL0RURCBTVkcgMS4xLy9FTiIgImh0dHA6Ly93d3cudzMub3JnL0dyYXBoaWNzL1NWRy8xLjEvRFREL3N2ZzExLmR0ZCI+PHN2ZyB0PSIxNjMxNjA4MTYyMzEwIiBjbGFzcz0iaWNvbiIgdmlld0JveD0iMCAwIDEwMjQgMTAyNCIgdmVyc2lvbj0iMS4xIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHAtaWQ9IjMzNjExIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayIgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiPjxkZWZzPjxzdHlsZSB0eXBlPSJ0ZXh0L2NzcyI+PC9zdHlsZT48L2RlZnM+PHBhdGggZD0iTTI4Ni4xNjUzMzMgNjcwLjE2NTMzM2E0Mi42NjY2NjcgNDIuNjY2NjY3IDAgMSAxLTYwLjMzMDY2Ni02MC4zMzA2NjZsMjU2LTI1NmE0Mi42NjY2NjcgNDIuNjY2NjY3IDAgMCAxIDU5LjAwOC0xLjI4bDI1NiAyMzQuNjY2NjY2YTQyLjY2NjY2NyA0Mi42NjY2NjcgMCAxIDEtNTcuNjg1MzM0IDYyLjg5MDY2N2wtMjI1Ljg3NzMzMy0yMDcuMDYxMzMzLTIyNy4xMTQ2NjcgMjI3LjExNDY2NnoiIGZpbGw9IiM5YTk4YzMiIHAtaWQ9IjMzNjEyIj48L3BhdGg+PC9zdmc+')
    0 0/24px 24px !important;
  padding: 0 !important;
  transform: rotate(135deg) !important;
}
</style>
