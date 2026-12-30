import { apiGet, apiSessionRevision, SITE_LINKS } from "@management";
import { fetchAdminCatalog, type AdminCatalogProject } from "@management/catalog";

export type GameCandidate = {
  slug: string;
  revision: string;
  name: string;
  description: string;
  category: string;
  cover: string;
  cover_aspect: number;
};
type Receipt = { games: GameCandidate[]; incomplete: boolean };

/** 只读管理端的已验收清单；用户身份变化或请求失败不视为空目录。 */
export function fetchCandidates(signal?: AbortSignal): Promise<Receipt> {
  const timeout = AbortSignal.timeout(12000);
  return apiGet<Receipt>("/admin/game-candidates", {
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout, cache: "no-store", redirect: "error",
  });
}

/** 在完整后台列表判重。旧记录可能用了其他标识、尾斜线或指向原域的完整链接。 */
export function unlistedGames(games: GameCandidate[], projects: AdminCatalogProject[]) {
  const slugs = new Set(projects.map(project => project.slug));
  const origins = new Set([new URL(SITE_LINKS.main).origin, new URL(SITE_LINKS.games).origin,
    "https://www.pingxingxian.space", "https://games.pingxingxian.space"]);
  const paths = new Set<string>();
  for (const project of projects) {
    try {
      const url = new URL(project.url, SITE_LINKS.main);
      if (origins.has(url.origin)) paths.add(url.pathname.replace(/\/+$/, ""));
    } catch (error) {
      // 历史无效地址不能当作站内入口，标识仍然参与判重。
      if (!(error instanceof TypeError)) throw error;
    }
  }
  return games.filter(game => !slugs.has(game.slug) && !paths.has("/play/" + game.slug));
}

/** 管理员确认保存时重新读取两端。游戏已回退、被他人收录或登录身份变化时不再提交旧草稿。 */
export async function requireCurrentGame(game: GameCandidate, session: number): Promise<void> {
  if (apiSessionRevision.value !== session) throw new Error("stale_admin_session");
  const [receipt, catalog] = await Promise.all([fetchCandidates(), fetchAdminCatalog()]);
  const projects = catalog.categories.flatMap(category => category.projects);
  if (apiSessionRevision.value !== session || !unlistedGames(receipt.games, projects)
    .some(row => row.slug === game.slug && row.revision === game.revision)) {
    throw new Error("stale_game_candidate");
  }
}
