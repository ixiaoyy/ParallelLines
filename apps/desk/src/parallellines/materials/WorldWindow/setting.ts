import {
  DEFAULT_CATEGORY,
  DEFAULT_SCENE_ID,
  WORLD_WINDOW_CATEGORIES,
  WORLD_WINDOW_SCENES,
} from './model'

export default {
  formData: {
    defaultScene: DEFAULT_SCENE_ID,
    defaultCategory: DEFAULT_CATEGORY,
  },
  formConf: () => ({
    defaultCategory: {
      label: '默认分类',
      type: 'select',
      option: {
        list: WORLD_WINDOW_CATEGORIES.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        label: 'label',
        value: 'value',
      },
    },
    defaultScene: {
      label: '默认窗景',
      type: 'select',
      option: {
        list: WORLD_WINDOW_SCENES.map((scene) => ({
          label: `${scene.title} · ${scene.provider}`,
          value: scene.id,
        })),
        label: 'label',
        value: 'value',
      },
    },
  }),
}
