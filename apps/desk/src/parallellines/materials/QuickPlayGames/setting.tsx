export default {
  formData: {
    scope: 'all',
    maxItems: 4,
    textColor: '#f8fafc',
    fontFamily: '',
    padding: 16,
  },
  formConf() {
    return {
      scope: {
        label: '游戏范围',
        type: 'select',
        option: {
          list: [
            { label: '全部精选', value: 'all' },
            { label: '站内直玩优先', value: 'original' },
          ],
          label: 'label',
          value: 'value',
        },
      },
      maxItems: {
        label: '展示数量',
        type: 'input-number',
        attrs: { min: 2, max: 8, step: 1 },
      },
      textColor: {
        label: '文字颜色',
        type: 'color-picker',
      },
      padding: {
        label: '内边距',
        type: 'input-number',
        attrs: { min: 0, max: 36, step: 2 },
      },
    }
  },
}
