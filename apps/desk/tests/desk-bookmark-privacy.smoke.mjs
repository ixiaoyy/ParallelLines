import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const entry = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15447/desk/')
assert.match(entry.origin, /^http:\/\/127\.0\.0\.1:\d+$/)
const target = 'https://work.example.invalid/private?token=synthetic#marker'
const legacy = 'https://kongfandong.cn/api/icon/v2?url=' + encodeURIComponent(target)
const dataImage = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const b = await chromium.launch({ executablePath: process.env.DESK_BROWSER_EXE, args: ['--no-sandbox'] })
try {
  const context = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 920 } })
  const page = await context.newPage()
  const leaked = []
  const opened = []
  await page.exposeFunction('testOpenedBookmark', url => opened.push(url))
  await context.route('**/*', route => {
    const u = new URL(route.request().url())
    if (/kongfandong\.cn$/.test(u.hostname) && /^\/api\/(icon|title)/.test(u.pathname)) leaked.push(u.pathname)
    if (u.origin !== entry.origin) return route.abort()
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 503, body: '{}' })
    return route.continue()
  })
  await page.addInitScript(({ target, legacy, dataImage }) => {
    window.open = url => { window.testOpenedBookmark(url); return null }
    localStorage.setItem('lang', 'zh-cn')
    if (localStorage.getItem('config')) return
    localStorage.setItem('pl_desk_preset_version', 'pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1', 'finished')
    const make = (material, id, y, componentSetting) => ({
      material, i: id, x: 0, y, w: 12, h: 5, position: 1, componentSetting,
      background: 'transparent', borderRadius: 10, zIndex: 1
    })
    localStorage.setItem('config', JSON.stringify({ list: [
      make('Bookmark', 'privacy-bookmark', 0, {
        boxSize: 44, boxRadius: 14, iconSize: 19, textFontSize: 12, jumpType: 1,
        bookmark: [
          { id: 'local', title: '本地图标', url: target, type: 'icon', iconType: 'network', iconPath: dataImage },
          { id: 'legacy', title: '旧书签', url: target, type: 'icon', iconType: 'network', iconPath: legacy },
          { id: 'folder', title: '常用', type: 'folder', children: [] }
        ]
      }),
      make('Collection', 'privacy-collection', 5, {
        userSettingKeyMap: {
          Q: { url: target, remark: '空图标', icon: '', iconType: 'api' },
          W: { url: target, remark: '旧图标', icon: legacy, iconType: 'api' },
          E: { url: target, remark: '图片缓存', icon: dataImage, iconType: 'api' }
        },
        position: 5, useKeyboardEvent: true, jumpType: 1, keyboardMaxWidth: 920,
        keyGutter: 5, keyBorderRadius: 4, keyBackground: '#fff', textColor: '#222', padding: 10
      })
    ] }))
  }, { target, legacy, dataImage })
  await page.goto(entry.href)
  const bookmarks = page.locator('.material-bookmark')
  const keyboard = page.locator('.material-collection')
  await keyboard.locator('.keys-box[title="旧图标"]').waitFor()
  assert.equal(await keyboard.locator('.keys-box[title="空图标"] .no-icon').textContent().then(x => x.trim()), '空')
  assert.equal(await keyboard.locator('.keys-box[title="旧图标"] img').count(), 0)
  assert.equal(await keyboard.locator('.keys-box[title="图片缓存"] img').getAttribute('src'), dataImage)
  assert.equal(await bookmarks.locator('[title="本地图标"] img').getAttribute('src'), dataImage)
  assert.equal(await bookmarks.locator('[title="旧书签"] img').count(), 0)
  await keyboard.locator('.keys-box[title="旧图标"] .edit-icon-box').click()
  await page.getByPlaceholder('请输入网站地址').waitFor()
  await page.getByRole('button', { name: '确认', exact: true }).click()
  await page.getByPlaceholder('请输入网站地址').waitFor({ state: 'hidden' })
  await keyboard.locator('.keys-box[title="空图标"]').click()
  await page.keyboard.press('KeyW')
  await bookmarks.locator('.btn-add-item').click()
  const addSite = page.getByRole('button', { name: '添加 什么动静', exact: true })
  await addSite.waitFor()
  assert.equal(await bookmarks.locator('[title="什么动静"]').count(), 0)
  await page.getByPlaceholder('搜索站点或工具').fill('神回复')
  await addSite.click()
  const site = bookmarks.locator('[title="什么动静"]')
  await site.waitFor()
  await site.click()
  await bookmarks.locator('.btn-add-item').click()
  assert.ok(await page.getByRole('button', { name: '已添加 什么动静' }).isDisabled())
  await page.getByRole('button', { name: '手动添加' }).click()
  await page.getByPlaceholder('请输入网站地址').fill(target)
  await page.getByPlaceholder('请输入网站名称').focus()
  assert.equal(await page.getByPlaceholder('请输入网站名称').inputValue(), '')
  await page.getByPlaceholder('请输入网站名称').fill('新本地书签')
  await page.getByRole('button', { name: '确认', exact: true }).click()
  const newBookmark = bookmarks.locator('[title="新本地书签"]')
  await newBookmark.waitFor()
  await page.reload()
  await newBookmark.waitFor()
  await newBookmark.click()
  assert.equal(await site.count(), 1)
  // 文件夹里的加号必须写到当前文件夹，不能误追加到外层书签栏。
  await bookmarks.locator('[title="常用"]').click()
  const folder = page.locator('.bookmark-popover-wrapper:visible')
  await folder.getByRole('button', { name: '添加书签' }).click()
  await page.getByRole('button', { name: '添加 平行人生' }).click()
  await folder.locator('[title="平行人生"]').waitFor({ timeout: 5000 })
  assert.equal(await bookmarks.locator('.bookmark-wrapper [title="平行人生"]').count(), 0)
  assert.deepEqual(opened, [target, target, 'https://pingxingxian.space/dongjing', target])
  assert.deepEqual(leaked, [])
  console.log('No metadata request on render, edit, save or reload; cached icons and exact click/keyboard targets retained.')
} finally {
  await b.close()
}
