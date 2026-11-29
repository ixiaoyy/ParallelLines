<template>
  <easy-dialog
    v-model="dialogVisible"
    width="300px"
    :height="`${dialogHeight}px`"
    fit-content
    custom-class="desk-confirm-dialog"
    :panel-attrs="{
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      'aria-describedby': messageId,
      onKeydown: trapFocus
    }"
    @close="close"
  >
    <template #title>
      <h2 :id="titleId" class="confirm-title">{{ dialogTitle || $t('提示') }}</h2>
    </template>
    <template #close>
      <button
        ref="closeButton"
        type="button"
        class="confirm-close"
        :aria-label="$t('关闭')"
        @click="closeDialog"
      >
        <span aria-hidden="true">×</span>
      </button>
    </template>
    <p :id="messageId" class="confirm-message">
      {{ message }}
    </p>
    <template #footer>
      <div class="confirm-actions">
        <button ref="cancelButton" type="button" class="btn" @click="closeDialog">
          {{ $t('取消') }}
        </button>
        <button ref="submitButton" type="button" class="btn btn-primary" @click="submit">
          {{ $t('确认') }}
        </button>
      </div>
    </template>
  </easy-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'

const dialogVisible = ref(false)
const message = ref('')
const dialogTitle = ref('')
const dialogHeight = ref(200)
const titleId = useId()
const messageId = useId()
const closeButton = ref<HTMLButtonElement>()
const cancelButton = ref<HTMLButtonElement>()
const submitButton = ref<HTMLButtonElement>()
let previousFocus: HTMLElement | null = null
let pending: { promise: Promise<void>; resolve: () => void; reject: () => void } | undefined

const confirm = (_message: string, options?: { title?: string, height?: number }) => {
  if (pending) return pending.promise
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  message.value = _message
  dialogTitle.value = options?.title ?? ''
  dialogHeight.value = options?.height ?? 200

  let resolve!: () => void
  let reject!: () => void
  const promise = new Promise<void>((onConfirm, onCancel) => {
    resolve = onConfirm
    reject = onCancel
  })
  pending = { promise, resolve, reject }
  dialogVisible.value = true
  return promise
}

watch(cancelButton, (button) => button?.focus({ preventScroll: true }), { flush: 'post' })

const trapFocus = (event: KeyboardEvent) => {
  if (event.key !== 'Tab') return
  const buttons = [closeButton.value, cancelButton.value, submitButton.value]
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (index === -1 || (event.shiftKey ? index === 0 : index === buttons.length - 1)) {
    event.preventDefault()
    buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus()
  }
}

const closeDialog = () => {
  dialogVisible.value = false
}

const close = () => {
  pending?.reject()
  pending = undefined
  const focus = previousFocus
  previousFocus = null
  nextTick(() => {
    if (!dialogVisible.value && focus?.isConnected) focus.focus({ preventScroll: true })
  })
}

const submit = () => {
  pending?.resolve()
  pending = undefined
  closeDialog()
}

defineExpose({
  confirm
})
</script>

<style lang="scss">
.easy-dialog-main.desk-confirm-dialog {
  .easy-dialog-title {
    flex: none;
    padding: 12px 54px 12px 18px !important;
  }

  .confirm-title {
    margin: 0;
    color: #0f172a;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .confirm-close {
    position: absolute;
    top: 5px;
    right: 8px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #64748b;
    font-size: 24px;
    line-height: 1;
    cursor: pointer;

    &:hover { background: #eef2f6; color: #0f172a; }
  }

  .easy-dialog-body { padding: 12px 18px !important; }

  .confirm-message {
    margin: 0;
    color: #0f172a;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .easy-dialog-footer {
    flex: none;
    padding: 0 !important;
  }

  .confirm-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    padding: 8px 12px;

    .btn {
      margin: 0;
      min-height: 40px;
    }
  }

  button:focus-visible {
    outline: 2px solid #1d4ed8;
    outline-offset: 2px;
  }
}
</style>
