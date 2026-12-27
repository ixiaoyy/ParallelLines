import { resolveRouteSeoMeta, useSeoMeta, type RouteSeoMeta } from "@/shared/seo/meta";
import {
  buildSeoSiteDescription, buildSiteStructuredData, readServerSiteStructuredData,
  SEO_SITE_STRUCTURED_DATA_ID, SEO_SITE_TAGLINE,
} from "@/shared/seo/structuredData";

/** 仅供无服务端游戏首屏的静态壳使用；单局独占文档，离开时不向下个页面传递品牌或账号数据。 */
export function applyStaticGameSeo(meta: RouteSeoMeta & { canonicalPath: string }) {
  const siteName = "平行线 ParallelLines";
  useSeoMeta(resolveRouteSeoMeta(meta, {
    routePath: meta.canonicalPath, siteTitle: "平行线", siteName, siteTagline: SEO_SITE_TAGLINE,
  }));
  // 有效的站点图谱可能带自定义域名和 Logo；不重建、不重复插入。
  if (readServerSiteStructuredData()) return;
  const script = document.createElement("script");
  script.id = SEO_SITE_STRUCTURED_DATA_ID;
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(buildSiteStructuredData({
    siteUrl: window.location.origin, title: "平行线",
    description: buildSeoSiteDescription(siteName), logoUrl: "/logo-lines-mark.png",
  }));
  const existing = document.getElementById(script.id);
  if (existing) existing.replaceWith(script);
  else document.head.append(script);
}
