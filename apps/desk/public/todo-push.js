// 仅注册在工作台作用域，不接管页面请求、缓存或论坛通知。
self.addEventListener('push', event => {
  const data = event.data?.json()
  if (!data || !['todo', 'todo-test'].includes(data.kind) || !Number.isSafeInteger(data.at)) return
  const test = data.kind === 'todo-test'
  event.waitUntil(self.registration.showNotification(test ? '测试通知' : '待办提醒', {
    body: test ? '这台设备已收到工作台推送。' : '有一条待办到了提醒时间，点击查看。',
    tag: [data.kind, data.device, data.task, data.day, data.at].join(':'),
    icon: new URL('favicon.png', self.registration.scope).href,
  }))
})

// 点击只聚焦工作台入口，不接受推送载荷提供的目标地址。
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const home = self.registration.scope
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const page = pages.find(client => client.url.startsWith(home))
    if (page) return page.focus()
    return self.clients.openWindow(home)
  })())
})
