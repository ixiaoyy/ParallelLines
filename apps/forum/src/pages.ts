import type { ForumPages } from "@/app/router";

// 仅本应用持有实现，其余页面由路由守卫交接整份文档。
export const forumPages: ForumPages = {
  HomePage: () => import("./pages/home/HomePage.vue"),
  BoardDirectoryPage: () => import("./pages/board/BoardDirectoryPage.vue"),
  SpacePage: () => import("@/pages/space/SpacePage.vue"),
  BoardPage: () => import("./pages/board/BoardPage.vue"),
  UserDirectoryPage: () => import("./pages/user/UserDirectoryPage.vue"),
  NewTopicPage: () => import("./pages/topic/NewTopicPage.vue"),
  MyInvitesPage: () => import("./pages/invites/MyInvitesPage.vue"),
  MessagesPage: () => import("./pages/messages/MessagesPage.vue"),
  EventsPage: () => import("./pages/events/EventsPage.vue"),
  MyReviewablesPage: () => import("./pages/moderation/MyReviewablesPage.vue"),
  SearchPage: () => import("./pages/search/SearchPage.vue"),
  TopicDetailPage: () => import("@/pages/topic/TopicDetailPage.vue"),
  UserProfilePage: () => import("@/pages/user/UserProfilePage.vue"),
};
