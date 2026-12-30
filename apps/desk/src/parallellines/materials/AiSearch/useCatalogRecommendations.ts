import { computed, ref, watch } from 'vue'
import { catalogTask, recommendFromCatalog, recommendationIntent } from '../../catalogRecommendations'
import { searchDeskEntries } from '../../deskEntrySearch'
import { loadPublicSearchCatalog, publicSearchCatalog } from '../../publicShortcutCatalog'
import { pendulumShortcut, popularSearchShortcuts, siteShortcuts, toolShortcuts } from '../../shortcutCatalog'

/** 有普通搜索输入时加载公共目录，并保留书签和内建快捷入口作为同一份候选。 */
export function useSearchCatalog(query: () => string, store: Parameters<typeof searchDeskEntries>[1]) {
  const hasQuery = computed(() => query().trim().length > 0)
  watch(hasQuery, active => { if (active) loadPublicSearchCatalog() })
  const catalogFailed = computed(() => hasQuery.value &&
    (publicSearchCatalog.projects.status === 'failed' || publicSearchCatalog.tools.status === 'failed'))
  const catalogLoading = computed(() => hasQuery.value &&
    (publicSearchCatalog.projects.status === 'loading' || publicSearchCatalog.tools.status === 'loading'))
  const retryCatalog = () => loadPublicSearchCatalog(true)
  const shortcutResults = computed(() => {
    if (!hasQuery.value) return []
    const { projects, tools } = publicSearchCatalog
    const candidates = [...tools.entries, ...projects.entries, pendulumShortcut, ...toolShortcuts, ...siteShortcuts, ...popularSearchShortcuts]
    return searchDeskEntries(query(), store, candidates)
  })
  return { hasQuery, catalogFailed, catalogLoading, retryCatalog, shortcutResults }
}

/** 借用普通搜索已读取的目录与请求状态，推荐不产生额外的搜索请求。 */
export function useCatalogRecommendations(query: () => string, allowed: () => boolean) {
  const open = ref(false)
  const catalogWork = computed(() => allowed() ? catalogTask(query()) : undefined)
  const recommendationRequest = computed(() => allowed() && !catalogWork.value ? recommendationIntent(query()) : null)
  const catalogRecommendation = computed(() => {
    const request = recommendationRequest.value
    if (!open.value || !request) return null
    const { projects, tools } = publicSearchCatalog
    const sources = [request.scope !== 'tools' ? projects : undefined, request.scope !== 'games' ? tools : undefined].filter(item => !!item)
    return {
      request,
      loading: sources.some(item => item?.status === 'loading' || item?.status === 'idle'),
      failed: sources.some(item => item?.status === 'failed'),
      ...recommendFromCatalog(request, projects.entries, tools.entries),
    }
  })
  return {
    catalogWork, recommendationRequest, catalogRecommendation,
    openRecommendations: () => { open.value = true },
    closeRecommendations: () => { open.value = false },
  }
}
