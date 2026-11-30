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
        :style="{ 'z-index': item.zIndex || 1 }"
      >
        <div
          v-if="!item.refresh"
          v-mouse-menu="{ disabled: () => isLock, params: item, menuList, iconType: 'vnode-icon' }"
          class="item-content"
          @contextmenu="handleLockedContextMenu(item, $event)"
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
          <div
            v-if="!isLock"
            class="card-edit-overlay"
            @mousedown.stop
            @pointerdown.stop
            @click.stop
          >
            <button
              type="button"
              class="card-edit-pill"
              title="编辑该组件"
              @click="editCompactItem(item)"
            >
              ✎ 编辑
            </button>
            <button
              type="button"
              class="card-edit-pill danger"
              title="删除该组件"
              aria-label="删除组件"
              @click="deleteCompactItem(item)"
            >
              ✕
            </button>
          </div>
          <button
            v-if="isLock"
            type="button"
            class="card-edit-shortcut"
            :aria-label="$t('编辑组件')"
            :title="$t('编辑组件')"
            @mousedown.stop
            @pointerdown.stop
            @click.stop="editCompactItem(item)"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20H4v-8L15.5 4.5a2 2 0 0 1 3 3L12 20z" />
              <path d="m14 6 4 4" />
            </svg>
          </button>
          <component
            :is="item.material"
            :element="item"
            :component-setting="item.componentSetting"
            @click="handleComponentClick(item, $event)"
          />
        </div>
      </grid-item>
    </grid-layout>
  </div>
  <!-- 中窄屏 / 分屏 / 移动端自动切为流式自适应排版，彻底杜绝重叠与截断 -->
  <div v-else-if="windowWidth > 0" class="compact-flow-wrapper">
    <template v-for="(item, idx) in sortedList" :key="item.i">
      <Teleport :to="workOverlay || 'body'" :disabled="!isWorkPinned(item.i)">
        <div
          v-if="!workDock || workDockOpen || isWorkPinned(item.i)"
          :id="item.customId || undefined"
          class="compact-flow-item"
          :class="[`grid-item-${item.material}`, { 'work-floating-card': isWorkPinned(item.i) }]"
          :style="workPinStyle(item.i)"
          :data-work-widget="workDock ? item.i : undefined"
        >
          <div v-if="workDock && workCanPin" class="work-card-bar">
            <button
              class="work-card-grip" type="button"
              :aria-label="'拖动 ' + getMaterialLabel(item.material)"
            title="按住拖动组件"
              @pointerdown="$emit('work-drag-start', item.i, $event)"
              @pointermove="$emit('work-drag-move', $event)"
              @pointerup="$emit('work-drag-end', $event)"
              @pointercancel="$emit('work-drag-cancel', $event)"
              @lostpointercapture="$emit('work-drag-cancel', $event)"
              @keydown.esc.stop="$emit('work-drag-cancel')"
            >
              <span aria-hidden="true">⠿</span> {{ getMaterialLabel(item.material) }}
            </button>
            <button
              v-if="isWorkPinned(item.i)" type="button" class="work-card-switch"
              @click="$emit('work-put-back', item.i)"
            >移回侧栏</button>
            <button
              v-else type="button" class="work-card-switch work-card-place"
              @click="$emit('work-place', item.i)"
            >放到网页</button>
          </div>
          <div v-if="!isLock && !workDock" class="compact-edit-bar" @click.stop>
            <span class="compact-edit-name">{{ getMaterialLabel(item.material) }}</span>
            <div class="compact-edit-actions">
              <button
                type="button"
                class="compact-edit-btn"
                :disabled="idx === 0"
                title="上移"
                @click="moveCompactItem(item, -1)"
              >
                ↑
              </button>
              <button
                type="button"
                class="compact-edit-btn"
                :disabled="idx === sortedList.length - 1"
                title="下移"
                @click="moveCompactItem(item, 1)"
              >
                ↓
              </button>
              <button
                type="button"
                class="compact-edit-btn primary"
                @click="editCompactItem(item)"
              >
                ✎ 编辑
              </button>
              <button
                type="button"
                class="compact-edit-btn danger"
                @click="deleteCompactItem(item)"
              >
                ✕ 删除
              </button>
            </div>
          </div>
          <div
            v-if="!item.refresh"
            v-mouse-menu="{ disabled: () => isLock, params: item, menuList, iconType: 'vnode-icon' }"
            class="item-content"
            @contextmenu="handleLockedContextMenu(item, $event)"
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
            <button
              v-if="isLock"
              type="button"
              class="card-edit-shortcut"
              :aria-label="$t('编辑组件')"
              :title="$t('编辑组件')"
              @mousedown.stop
              @pointerdown.stop
              @click.stop="editCompactItem(item)"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20H4v-8L15.5 4.5a2 2 0 0 1 3 3L12 20z" />
                <path d="m14 6 4 4" />
              </svg>
            </button>
            <component
              :is="item.material"
              :element="item"
              :component-setting="item.componentSetting"
              @click="handleComponentClick(item, $event)"
            />
          </div>
        </div>
      </Teleport>
    </template>
  </div>
  <div v-if="!workDock" class="affix-wrapper">
    <div
      v-for="element in affix"
      :id="element.customId || undefined"
      :key="element.i"
      v-to-control="{
        positionMode: element.affixInfo ? element.affixInfo.mode : 1,
        moveCursor: false,
        disabled: () => isLock,
        arrowOptions: {
          lineColor: '#9a98c3',
          size: 12,
          padding: 8
        }
      }"
      class="affix-item"
      :class="[!isLock && 'show-outline-2', isToControlFinishedInit && 'finished-init']"
      :style="{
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
        v-mouse-menu="{ disabled: () => isLock, params: element, menuList, iconType: 'vnode-icon' }"
        class="affix-item-content"
        @contextmenu="handleLockedContextMenu(element, $event)"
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
        <div
          v-if="!isLock"
          class="card-edit-overlay"
          @mousedown.stop
          @pointerdown.stop
          @click.stop
        >
          <button
            type="button"
            class="card-edit-pill"
            title="编辑该组件"
            @click="editCompactItem(element)"
          >
            ✎ 编辑
          </button>
          <button
            type="button"
            class="card-edit-pill danger"
            title="删除该组件"
            aria-label="删除组件"
            @click="deleteCompactItem(element)"
          >
            ✕
          </button>
        </div>
        <button
          v-if="isLock"
          type="button"
          class="card-edit-shortcut"
          :aria-label="$t('编辑组件')"
          :title="$t('编辑组件')"
          @mousedown.stop
          @pointerdown.stop
          @click.stop="editCompactItem(element)"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20H4v-8L15.5 4.5a2 2 0 0 1 3 3L12 20z" />
            <path d="m14 6 4 4" />
          </svg>
        </button>
        <component
          :is="element.material"
          :element="element"
          :component-setting="element.componentSetting"
          @click="handleComponentClick(element, $event)"
        />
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
import {
  defineComponent,
  type PropType,
  ref,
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
import type { WorkPins } from '@/parallellines/components/deskWorkPins'
export default defineComponent({
  name: 'Layout',
  props: {
    workDock: Boolean,
    workDockOpen: Boolean,
    workCanPin: Boolean,
    workOverlay: Object as PropType<HTMLElement>,
    workPins: Object as PropType<WorkPins>
  },
  components: {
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
    GameLibrary: defineAsyncComponent(() => import('@/parallellines/materials/GameLibrary/index.vue')),
    CircleHot: defineAsyncComponent(() => import('@/parallellines/materials/CircleHot/index.vue')),
    TimestampConverter: defineAsyncComponent(() => import('@/parallellines/materials/TimestampConverter/index.vue')),
    JsonFormatter: defineAsyncComponent(() => import('@/parallellines/materials/JsonFormatter/index.vue')),
    HotBoard: defineAsyncComponent(() => import('@/parallellines/materials/HotBoard/index.vue')),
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
  emits: ['edit', 'work-place', 'work-put-back', 'work-drag-start', 'work-drag-move', 'work-drag-end', 'work-drag-cancel'],
  setup(props, { emit }) {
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

    const isCompactViewport = computed(() => props.workDock || windowWidth.value < 960)
    const sortedList = computed(() => {
      const grid = [...list.value].sort((a, b) => (a.y - b.y) || (a.x - b.x))
      if (!props.workDock) return grid
      return [...grid, ...(store.affix || []).filter((item: any) => isAllowedMaterial(item?.material))]
    })

    const isWorkPinned = (id: string) =>
      props.workDock && props.workCanPin && !!props.workOverlay && !!props.workPins &&
      id in props.workPins
    const workPinStyle = (id: string) => isWorkPinned(id)
      ? { '--work-x': props.workPins![id].x, '--work-y': props.workPins![id].y }
      : undefined

    const getMaterialLabel = (material: string) =>
      MATERIAL_LIST_MAP[material]?.text || material

    const editCompactItem = (item: ComponentOptions) => {
      emit('edit', item.i)
    }

    const handleLockedContextMenu = (item: ComponentOptions, event: MouseEvent) => {
      if (!isLock.value || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const controls = 'a, button, input, textarea, select, label, summary, audio, video, canvas, [tabindex], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="textbox"], [role="menuitem"], [data-desk-native-context]'
      if (event.target.closest(controls) || window.getSelection()?.isCollapsed === false) return
      event.preventDefault()
      event.stopPropagation()
      editCompactItem(item)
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
      const ordered = [...sortedList.value]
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

    const rowHeight = computed(() => {
      const h = windowHeight.value / 27
      return h > 40 ? 40 : h < 20 ? 20 : h
    })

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

    const affix = computed(() =>
      (store.affix || []).filter((item: any) => isAllowedMaterial(item?.material))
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
      list,
      isCompactViewport,
      sortedList,
      isWorkPinned,
      workPinStyle,
      getMaterialLabel,
      editCompactItem,
      handleLockedContextMenu,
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
    > :not(:is(.bg, .card-edit-overlay, .card-edit-shortcut)) {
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

  .compact-edit-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 12px;
    background: rgba(15, 23, 42, 0.72);
    backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: #f8fafc;
  }

  .compact-edit-name {
    font-size: 12px;
    font-weight: 600;
    opacity: 0.92;
  }

  .compact-edit-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .compact-edit-btn {
    height: 28px;
    padding: 0 9px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.1);
    color: #f8fafc;
    font-size: 12px;
    cursor: pointer;

    &:disabled {
      opacity: 0.35;
      cursor: default;
    }

    &.primary {
      background: rgba(59, 130, 246, 0.35);
      border-color: rgba(96, 165, 250, 0.55);
    }

    &.danger {
      background: rgba(239, 68, 68, 0.32);
      border-color: rgba(248, 113, 113, 0.55);
    }
  }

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

    > :not(:is(.bg, .card-edit-overlay, .card-edit-shortcut)) {
      position: relative;
      z-index: 1;
    }
  }
}
.work-card-bar {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 6px;
  color: #f8fafc;
  border-radius: 8px;
  background: #26364b;
  min-width: 0;
}
.work-card-grip, .work-card-switch {
  min-height: 34px;
  border: 0;
  border-radius: 8px;
  padding: 5px 9px;
  background: transparent;
  color: inherit;
  font-size: .875rem;
}
.work-card-grip {
  text-align: start;
  flex: 1;
  cursor: grab;
  touch-action: none;
  user-select: none;
  &:active { cursor: grabbing; }
}
.work-card-switch {
  cursor: pointer;
  white-space: nowrap;
  &:hover { background: #374e69; }
}
.work-card-place { background: #2456a5; }
.work-card-place:hover { background: #1d4ed8; }
.work-floating-card {
  position: absolute;
  z-index: 1;
  left: calc(8px + (100% - 16px) * var(--work-x));
  top: calc(8px + (100% - 16px) * var(--work-y));
  transform: translate(calc(-100% * var(--work-x)), calc(-100% * var(--work-y)));
  box-sizing: border-box;
  width: min(350px, calc(100% - 16px));
  max-height: min(68%, 470px);
  overflow: hidden;
  gap: 0;
  border: 1px solid #64748b;
  border-radius: 10px;
  background: #142238;
  color: #f8fafc;
  box-shadow: 0 8px 24px #0f172a55;
  pointer-events: auto;
  &:focus-within { z-index: 2; }
  .work-card-bar { flex: none; border-radius: 0; }
  .item-content { overflow: auto; scrollbar-width: thin; min-height: 0; }
}
@media (pointer: coarse) {
  .work-card-grip, .work-card-switch { min-height: 44px; }
}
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
      > :not(:is(.bg, .card-edit-overlay, .card-edit-shortcut)) {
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
.card-edit-shortcut {
  position: absolute;
  inset-block-start: 5px;
  inset-inline-end: 5px;
  z-index: 40;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.88);
  color: #fff;
  opacity: 0;
  pointer-events: none;
  cursor: pointer;
}

.item-content:hover > .card-edit-shortcut,
.affix-item-content:hover > .card-edit-shortcut,
.card-edit-shortcut:focus-visible {
  opacity: 1;
  pointer-events: auto;
}

.card-edit-shortcut:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -4px;
}

@media (any-pointer: coarse), (hover: none) {
  .card-edit-shortcut {
    width: 44px;
    height: 44px;
    opacity: 1;
    pointer-events: auto;
  }
}

.card-edit-overlay {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  pointer-events: auto;
}
.card-edit-pill {
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(15, 23, 42, 0.82);
  backdrop-filter: blur(12px);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;

  &:hover {
    background: rgba(37, 99, 235, 0.92);
    border-color: rgba(147, 197, 253, 0.7);
  }

  &.danger {
    width: 26px;
    padding: 0;
    &:hover {
      background: rgba(239, 68, 68, 0.92);
      border-color: rgba(252, 165, 165, 0.75);
    }
  }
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
