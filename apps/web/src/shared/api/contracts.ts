import type { UserPublic as AuthUserPublic, LoginResponse } from "@/features/auth/model";
import type { AdminUserResponse, AdminUserUpdateRequest } from "@/features/admin/model";
import type { AnalyticsReportResponse } from "@/features/analytics/model";
import type { BoardResponse } from "@/features/boards/model";
import type { AdminCatalogCategory, AdminCatalogProject } from "@/features/catalog/adminModel";
import type {
  CatalogCategoryResponse,
  CatalogProjectResponse,
  CatalogRatingResponse,
} from "@/features/catalog/model";
import type {
  DailyReportInput,
  DailyReportProfile,
  DailyReportRecord,
  DailyReportSession,
} from "@/features/dailyReports/model";
import type { PostResponse } from "@/features/posts/model";
import type { MigrationUserRecord } from "@/features/migrations/model";
import type { UserRelationshipUser } from "@/features/social/model";
import type {
  SpaceComment,
  SpaceCommentPage,
  SpaceJournalCreatePayload,
  SpaceJournalUpdatePayload,
  SpaceSetting,
} from "@/features/space/model";
import type { CreateTopicRequest, PollResponse, TopicResponse } from "@/features/topics/model";
import type { UserDirectoryEntry, UserProfile } from "@/features/users/model";
import type { SharedWishItem, SharedWishTree } from "@/features/wish-tree/shared-api";
import type { components } from "@/shared/api/generated";
import type { UnifiedAccess, UnifiedLogout } from "@/features/auth/unified/api";
import type { UnifiedState } from "@/features/auth/unified/protocol";
import type { FeedbackItem, FeedbackUpdate } from "@/features/feedback/model";

type IsApiCompatible<Manual, Generated> = [Manual] extends [Generated] ? true : false;
type AssertApiCompatible<Check extends true> = Check;

export type ApiContractChecks = {
  feedback: AssertApiCompatible<IsApiCompatible<FeedbackItem, components["schemas"]["FeedbackItem"]>>;
  feedbackUpdate: AssertApiCompatible<IsApiCompatible<FeedbackUpdate, components["schemas"]["FeedbackUpdate"]>>;
  wishItem: AssertApiCompatible<IsApiCompatible<SharedWishItem, components["schemas"]["WishItemPublic"]>>;
  wishTree: AssertApiCompatible<IsApiCompatible<SharedWishTree, components["schemas"]["WishTreePublic"]>>;
  unifiedState: AssertApiCompatible<IsApiCompatible<UnifiedState, components["schemas"]["UnifiedStateResponse"]>>;
  unifiedAccess: AssertApiCompatible<IsApiCompatible<UnifiedAccess, components["schemas"]["UnifiedAccessResponse"]>>;
  unifiedLogout: AssertApiCompatible<IsApiCompatible<UnifiedLogout, components["schemas"]["UnifiedLogoutResponse"]>>;
  catalogCategory: AssertApiCompatible<
    IsApiCompatible<CatalogCategoryResponse, components["schemas"]["CatalogCategoryResponse"]>
  >;
  catalogProject: AssertApiCompatible<
    IsApiCompatible<CatalogProjectResponse, components["schemas"]["CatalogProjectResponse"]>
  >;
  catalogRating: AssertApiCompatible<
    IsApiCompatible<CatalogRatingResponse, components["schemas"]["CatalogRatingStateResponse"]>
  >;
  adminCatalogCategory: AssertApiCompatible<
    IsApiCompatible<AdminCatalogCategory, components["schemas"]["AdminCatalogCategoryResponse"]>
  >;
  adminCatalogProject: AssertApiCompatible<
    IsApiCompatible<AdminCatalogProject, components["schemas"]["AdminCatalogProjectResponse"]>
  >;
  adminAnalyticsReport: AssertApiCompatible<
    IsApiCompatible<AnalyticsReportResponse, components["schemas"]["AdminAnalyticsReport"]>
  >;
  adminUserResponse: AssertApiCompatible<
    IsApiCompatible<AdminUserResponse, components["schemas"]["AdminUserResponse"]>
  >;
  adminUserUpdateRequest: AssertApiCompatible<
    IsApiCompatible<AdminUserUpdateRequest, components["schemas"]["AdminUserUpdateRequest"]>
  >;
  boardResponse: AssertApiCompatible<
    IsApiCompatible<BoardResponse, components["schemas"]["BoardResponse"]>
  >;
  topicResponse: AssertApiCompatible<
    IsApiCompatible<TopicResponse, components["schemas"]["TopicResponse"]>
  >;
  postResponse: AssertApiCompatible<
    IsApiCompatible<PostResponse, components["schemas"]["PostResponse"]>
  >;
  pollResponse: AssertApiCompatible<
    IsApiCompatible<PollResponse, components["schemas"]["PollResponse"]>
  >;
  createTopicRequest: AssertApiCompatible<
    IsApiCompatible<CreateTopicRequest, components["schemas"]["TopicCreateRequest"]>
  >;
  userPublic: AssertApiCompatible<
    IsApiCompatible<AuthUserPublic, components["schemas"]["UserPublic"]>
  >;
  userProfile: AssertApiCompatible<
    IsApiCompatible<UserProfile, components["schemas"]["UserProfileResponse"]>
  >;
  userDirectory: AssertApiCompatible<
    IsApiCompatible<UserDirectoryEntry, components["schemas"]["UserDirectoryResponse"]>
  >;
  userRelationshipUser: AssertApiCompatible<
    IsApiCompatible<UserRelationshipUser, components["schemas"]["UserRelationshipUserResponse"]>
  >;
  // 评论与原记录分开验证，保留作者身份和删除权限。
  spaceComment: AssertApiCompatible<
    IsApiCompatible<SpaceComment, components["schemas"]["SpaceJournalCommentResponse"]>
  >;
  spaceCommentPage: AssertApiCompatible<
    IsApiCompatible<SpaceCommentPage, components["schemas"]["SpaceJournalCommentPage"]>
  >;
  // 保证手账未记录状态与预算设置仍符合后端请求合同。
  spaceJournalCreateRequest: AssertApiCompatible<
    IsApiCompatible<SpaceJournalCreatePayload, components["schemas"]["SpaceJournalCreateRequest"]>
  >;
  spaceJournalUpdateRequest: AssertApiCompatible<
    IsApiCompatible<SpaceJournalUpdatePayload, components["schemas"]["SpaceJournalUpdateRequest"]>
  >;
  spaceSettingUpdateRequest: AssertApiCompatible<
    IsApiCompatible<Omit<SpaceSetting, "user_id">, components["schemas"]["SpaceSettingUpdateRequest"]>
  >;
  migrationUserRecord: AssertApiCompatible<
    IsApiCompatible<MigrationUserRecord, components["schemas"]["MigrationUserRecord"]>
  >;
  loginResponse: AssertApiCompatible<
    IsApiCompatible<LoginResponse, components["schemas"]["LoginResponse"]>
  >;
  dailyReportInput: AssertApiCompatible<
    IsApiCompatible<DailyReportInput, components["schemas"]["DailyReportSessionStartRequest"]>
  >;
  dailyReportProfile: AssertApiCompatible<
    IsApiCompatible<DailyReportProfile, components["schemas"]["DailyReportProfileResponse"]>
  >;
  dailyReportSession: AssertApiCompatible<
    IsApiCompatible<DailyReportSession, components["schemas"]["DailyReportSessionResponse"]>
  >;
  dailyReportRecord: AssertApiCompatible<
    IsApiCompatible<DailyReportRecord, components["schemas"]["DailyReportResponse"]>
  >;
};
