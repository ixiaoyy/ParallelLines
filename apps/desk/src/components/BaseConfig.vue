<template>
  <easy-dialog
    v-model="dialogVisible"
    :title="editId ? $t('编辑组件') : $t('添加组件')"
    custom-class="desk-config-dialog"
    width="min(840px, calc(100vw - 24px))"
    height="min(640px, calc(100dvh - 24px))"
  >
    <div class="main-config">
      <div class="base-config-wrapper">
        <h2 class="config-title">
          {{ $t('基础配置') }}
        </h2>
        <WarnLock v-if="!isLayoutLocked" />
        <div class="form-wrapper scrollbar1">
          <el-form ref="form" label-position="top" :model="state.formData">
            <el-form-item :label="$t('物料组件')">
              <MaterialSelector
                v-model="state.formData.material"
                :disabled="!!editId"
                @change="updateDefaultSetting();updateComponentSetting(false)"
              />
            </el-form-item>
            <el-form-item :label="$t('定位模式')">
              <el-radio-group
                v-model="state.formData.position"
                :disabled="!!editId"
                @change="resetSizeForPosition"
                style="margin-right: 8px"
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
            </el-form-item>
            <el-form-item v-if="state.formData.position === 2" :label="$t('Fixed方向')">
              <div class="flex-center-y">
                <PositionSelector
                  v-model="state.formData.affixInfo.mode"
                  :mode="2"
                  :show-chinese-text="false"
                  @change="handleResetAffix"
                />
                <div>
                  <div class="flex-center-y">
                    <div class="bold" style="width: 68px; text-align: right; margin: 8px 4px 0">
                      {{ affixY }}
                    </div>
                    <el-input-number
                      v-model="state.formData.affixInfo.y"
                      controls-position="right"
                      style="width: 100px"
                    />
                  </div>
                  <div class="flex-center-y">
                    <div class="bold" style="width: 68px; text-align: right; margin: 0 4px">
                      {{ affixX }}
                    </div>
                    <el-input-number
                      v-model="state.formData.affixInfo.x"
                      controls-position="right"
                      style="width: 100px"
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
            <el-form-item :label="$t('组件尺寸')">
              <div class="form-row-control size-control">
                <div class="label">
                  {{ $t('宽度') }}
                </div>
                <div class="content">
                  <el-input-number
                    v-model="state.formData.w"
                    :aria-label="$t('宽度')"
                    controls-position="right"
                    :min="state.formData.position === 1 ? 1 : 40"
                    :max="state.formData.position === 1 ? 12 : 1920"
                    style="width: 100px"
                  />
                  <span class="unit">{{ state.formData.position === 1 ? 'FR' : 'PX' }}</span>
                  <Tips>
                    <div style="line-height: 1.5">
                      <p>{{ $t('sizeUnitTips1') }}</p>
                      <p>{{ $t('sizeUnitTips2') }}</p>
                      <p>{{ $t('sizeUnitTips3') }}</p>
                    </div>
                  </Tips>
                </div>
              </div>
              <div class="form-row-control size-control">
                <div class="label">
                  {{ $t('高度') }}
                </div>
                <div class="content">
                  <el-input-number
                    v-model="state.formData.h"
                    :aria-label="$t('高度')"
                    controls-position="right"
                    :min="state.formData.position === 1 ? 1 : 40"
                    :max="state.formData.position === 1 ? 24 : 1920"
                    style="width: 100px"
                  />
                  <span class="unit">{{ state.formData.position === 1 ? 'FR' : 'PX' }}</span>
                </div>
              </div>
            </el-form-item>
            <el-form-item :label="$t('背景')">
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
            </el-form-item>
            <el-form-item :label="$t('其他配置')">
              <div class="form-row-control">
                <div class="label">
                  {{ $t('圆角') }}
                </div>
                <div class="content">
                  <el-input-number
                    v-model="state.formData.borderRadius"
                    controls-position="right"
                    :min="0"
                    :max="100"
                    style="width: 100px"
                  />
                  <span class="font-control">px</span>
                </div>
              </div>
              <div class="form-row-control">
                <div class="label">
                  {{ $t('阴影') }}
                </div>
                <div class="content">
                  <el-input
                    v-model="state.formData.boxShadow"
                    style="width: 100%"
                    clearable
                    :placeholder="$t('shadowPlaceholder')"
                  />
                </div>
                <Tips :content="$t('shadowTips')" />
              </div>
              <div class="form-row-control">
                <div class="label">
                  zIndex
                </div>
                <div class="content">
                  <el-input-number
                    v-model="state.formData.zIndex"
                    controls-position="right"
                    :min="0"
                    :max="9999"
                    style="width: 100px"
                  />
                </div>
                <Tips :content="$t('zIndexTips')" />
              </div>
              <div class="form-row-control">
                <div class="label">
                  {{ $t('ID属性注入') }}
                </div>
                <div class="content">
                  <el-input
                    v-model="state.formData.customId"
                    :placeholder="$t('组件自定义ID')"
                    clearable
                  />
                </div>
                <Tips :content="$t('customIdTips')" />
              </div>
            </el-form-item>
          </el-form>
        </div>
      </div>
      <div class="component-config-wrapper">
        <h2 class="config-title">
          {{ $t('组件配置') }}<span class="material-text">#{{ state.formData.material }}</span>
        </h2>
        <div v-if="state.formData.componentSetting" class="form-wrapper scrollbar1">
          <StandardForm
            ref="form"
            :form-data="state.formData.componentSetting"
            :form-conf="state.componentFormConf"
            label-width="120px"
          />
        </div>
      </div>
    </div>
    <template #footer>
      <div class="config-footer">
        <button class="config-action" type="button" @click="close">
          {{ $t('取消') }}
        </button>
        <button class="config-action config-action--primary" type="button" @click="submit">
          {{ $t('确认') }}
        </button>
      </div>
    </template>
  </easy-dialog>
</template>

<script lang="ts">
import { computed, defineAsyncComponent, defineComponent, reactive, ref } from 'vue'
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
import { useI18n } from 'vue-i18n'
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
      loader: () => import('@/components/FormControl/BackgroundFilterSelector.vue'),
      // loadingComponent: TextLoading
    }),
    WarnLock,
    PositionSelector,
    Tips,
    StandardForm
  },
  setup() {
    const store = useStore()

    const form = ref()
    const state = reactive({
      formData: JSON.parse(JSON.stringify(DEFAULT_SETTING)),
      componentFormConf: {}
    })

    const editId = ref('')

    const { t } = useI18n()

    const dialogVisible = ref(false)
    const isLayoutLocked = computed(() => store.isLock)
    /** 编辑既有组件，或打开组件库交接来的完整添加草稿；两种入口均保留原值。 */
    const open = (_editId?: string, addDraft?: ComponentOptions) => {
      dialogVisible.value = true
      if (_editId) {
        const _getSetting = store.getComponentSetting(_editId)
        state.formData = clone(_getSetting)
        state.formData.componentSetting = { ...Setting[state.formData.material].formData, ...JSON.parse(JSON.stringify(_getSetting.componentSetting))}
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
      if (editId.value) {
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
      if (!editId.value && store.isLock) {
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
      state,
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
      dialogVisible,
      isLayoutLocked
    }
  }
})
</script>
<style lang="scss" scoped>
:global(.easy-dialog-main.desk-config-dialog .easy-dialog-title) {
  padding: 8px 20px !important;
}

:global(.easy-dialog-main.desk-config-dialog .easy-dialog-static-title::after) {
  display: none !important;
}

:global(.easy-dialog-main.desk-config-dialog .easy-dialog-body) {
  min-height: 0;
  height: auto;
  overflow: hidden;
  padding: 0 !important;
}

:global(.easy-dialog-main.desk-config-dialog .easy-dialog-footer) {
  flex: none;
  padding: 0 !important;
  border: 0 !important;
}

.main-config {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  color: #0f172a;
}

.base-config-wrapper,
.component-config-wrapper {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 16px 20px 0;
}

.base-config-wrapper {
  background: rgba(241, 245, 249, 0.55);
  border-inline-end: 1px solid #e2e8f0;
}

.config-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 15px;
  line-height: 1.4;
  font-weight: 650;
  margin: 0 0 14px;
}

.material-text {
  max-inline-size: 100%;
  overflow-wrap: anywhere;
  padding: 1px 8px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.form-wrapper {
  min-height: 0;
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 4px 16px 0;
}

.base-config-wrapper :deep(.el-form-item) {
  margin-bottom: 16px;
}

.base-config-wrapper :deep(.el-form-item__label) {
  color: #334155;
  font-size: 13px;
  font-weight: 650;
}

.base-config-wrapper :deep(.el-radio-group) {
  gap: 4px 14px;
}

.base-config-wrapper :deep(.el-radio) {
  margin-inline-end: 0;
}

.base-config-wrapper :deep(.flex-center-y) {
  flex-wrap: wrap;
}

.base-config-wrapper :deep(.material-selector-wrapper) {
  flex-wrap: wrap;
  gap: 8px;
  max-width: 100%;
}

.base-config-wrapper :deep(.material-selector-wrapper > .current-selected) {
  max-width: 100%;
  margin-inline-end: 0;
}

.base-config-wrapper :deep(.material-selector-wrapper > .btn) {
  min-height: 36px;
  border: 1px solid #cbd5e1 !important;
  background: #fff !important;
  box-shadow: none;
  color: #334155 !important;
}

.base-config-wrapper :deep(.material-selector-wrapper > .btn:hover:not(:disabled)),
.base-config-wrapper :deep(.material-selector-wrapper > .btn:disabled) {
  color: #475569 !important;
  background: #f1f5f9 !important;
}

.form-row-control {
  display: grid;
  grid-template-columns: minmax(3.5rem, 6rem) minmax(0, 1fr);
  align-items: center;
  gap: 4px 8px;
  margin-bottom: 8px;
  width: 100%;

  .label {
    color: #334155;
    font-size: 13px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .content {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    min-width: 0;
    gap: 6px;
  }
}

.form-row-control.size-control {
  grid-template-columns: 3.5rem minmax(0, 1fr);
}

.font-control,
.unit {
  font-size: 12px;
  color: #475569;
}

.config-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  border-top: 1px solid #e2e8f0;
  padding: 12px 20px;
  background: rgba(255, 255, 255, 0.75);
}

.config-action {
  min-height: 40px;
  min-width: 76px;
  padding: 6px 16px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
  color: #334155;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
}

.config-action:hover {
  background: #f1f5f9;
}

.config-action--primary {
  border-color: $color-primary;
  background: $color-primary;
  color: #fff;

  &:hover {
    background: darken($color-primary, 8%);
  }
}

.config-action:focus-visible,
.base-config-wrapper :deep(.material-selector-wrapper > .btn:focus-visible) {
  outline: 2px solid $color-primary;
  outline-offset: 2px;
}

@media (max-width: 680px) {
  :global(.easy-dialog-main.desk-config-dialog .easy-dialog-body) {
    overflow: hidden auto;
    overscroll-behavior: contain;
  }
  .main-config {
    display: block;
    height: auto;
  }
  .base-config-wrapper,
  .component-config-wrapper {
    display: block;
    padding: 14px 16px 4px;
  }
  .base-config-wrapper {
    border-inline-end: 0;
    border-bottom: 1px solid #e2e8f0;
  }
  .form-wrapper {
    overflow: visible;
    padding-inline-end: 0;
  }
  .config-footer {
    padding: 10px 16px;
  }
}
</style>
