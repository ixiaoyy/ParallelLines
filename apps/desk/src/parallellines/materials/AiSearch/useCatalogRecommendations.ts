import { computed, ref } from 'vue'
import { catalogTask, recommendFromCatalog, recommendationIntent } from '../../catalogRecommendations'
import { publicSearchCatalog } from '../../publicShortcutCatalog'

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
