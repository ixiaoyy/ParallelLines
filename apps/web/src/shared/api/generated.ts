// Generated from apps/api/openapi/openapi.json by apps/web/scripts/generate-openapi-types.mjs.
// Do not edit by hand. Run: pnpm --dir apps/web openapi:types

export interface components {
  schemas: {
    AdminAnalyticsReport: {
      sites: Array<components["schemas"]["AnalyticsSiteRow"]>;
      start_date: string;
      totals: components["schemas"]["AnalyticsTotals"];
      trend: Array<components["schemas"]["AnalyticsBucket"]>;
      updated_at: string;
    };
    AdminBackgroundJobLogResponse: {
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      event: string;
      id: string;
      job_id: string;
      message: string;
    };
    AdminBackgroundJobResponse: {
      attempts: number;
      created_at: string;
      finished_at?: string | null;
      id: string;
      idempotency_key?: string | null;
      last_error?: string | null;
      locked_at?: string | null;
      locked_by?: string | null;
      max_attempts: number;
      priority: number;
      queue: string;
      result?: {
      [key: string]: unknown;
    } | null;
      run_at: string;
      status: string;
      task_name: string;
      updated_at: string;
    };
    AdminCatalogCategoryResponse: {
      created_at: string;
      icon_upload_id: string | null;
      icon_url: string | null;
      id: string;
      is_visible: boolean;
      name: string;
      projects: Array<components["schemas"]["AdminCatalogProjectResponse"]>;
      slug: string;
      sort_order: number;
      updated_at: string;
    };
    AdminCatalogProjectResponse: {
      ai_rating?: components["schemas"]["CatalogAiRatingResponse"] | null;
      author_name: string | null;
      author_url: string | null;
      average_score: number | null;
      category_id: string;
      created_at: string;
      description: string | null;
      icon_upload_id: string | null;
      icon_url: string | null;
      id: string;
      is_visible: boolean;
      kind: "external" | "internal";
      my_score: number | null;
      name: string;
      rating_count: number;
      rating_score_sum: number;
      slug: string;
      sort_order: number;
      updated_at: string;
      url: string;
      view_count?: number;
    };
    AdminCatalogResponse: {
      categories: Array<components["schemas"]["AdminCatalogCategoryResponse"]>;
    };
    AdminCatalogSubmissionResponse: {
      author_name: string | null;
      category_name: string;
      contact: string | null;
      cover_url: string | null;
      created_at: string;
      id: string;
      project_id: string | null;
      project_name: string;
      reviewed_at: string | null;
      reviewed_by_id: string | null;
      status: "pending" | "approved" | "rejected";
      updated_at: string;
      url: string;
    };
    AdminEmailLogResponse: {
      kind: string;
      sent_at: string;
      subject: string;
      to_email: string;
    };
    AdminServiceStatusResponse: {
      detail: string;
      name: string;
      status: "ok" | "degraded" | "unknown";
    };
    AdminStatsResponse: {
      audit_logs: number;
      boards: number;
      pending_flags: number;
      posts: number;
      spam_actions: number;
      topics: number;
      users: number;
    };
    AdminSystemOverviewResponse: {
      environment: string;
      queue: {
      [key: string]: unknown;
    };
      recent_audit_logs: Array<components["schemas"]["AuditLogResponse"]>;
      recent_email_logs: Array<components["schemas"]["AdminEmailLogResponse"]>;
      recent_errors: Array<{
      [key: string]: unknown;
    }>;
      services: Array<components["schemas"]["AdminServiceStatusResponse"]>;
      stats: components["schemas"]["AdminStatsResponse"];
      version: string;
    };
    AdminUserResponse: {
      avatar_url?: string | null;
      badges?: Array<components["schemas"]["UserBadgeResponse"]>;
      created_at: string;
      email: string | null;
      experience_to_next_level: number;
      experience_total: number;
      id: string;
      is_persona: boolean;
      last_seen_at?: string | null;
      level: number;
      level_progress_percent: number;
      persona_kind: "editorial" | "automation" | "fictional" | null;
      points_balance: number;
      post_count: number;
      role: string;
      status: string;
      topic_count: number;
      trust_level: number;
      trust_level_label: string;
      two_factor_enabled: boolean;
      updated_at: string;
      username: string;
    };
    AdminUserUpdateRequest: {
      adjustment_reason?: string | null;
      experience_delta?: number | null;
      is_persona?: boolean | null;
      level?: number | null;
      persona_kind?: "editorial" | "automation" | "fictional" | null;
      points_delta?: number | null;
      role?: "user" | "moderator" | "admin" | null;
      status?: "pending_verification" | "active" | "silenced" | "suspended" | "deleted" | null;
    };
    AfeiAccount: {
      arrears: number;
      cat_story: string;
      expense: number;
      income: number;
      interview: string | null;
      job: string;
      paid_today: boolean;
      rent: number;
      rent_in_days: number;
      shifts: number;
      startup_stage: number;
      study_sessions: number;
      wage: number;
      worked_minutes: number;
    };
    AfeiAwayItem: {
      content: string;
      event_id?: number | null;
      kind: "suggestion_echo" | "milestone" | "story";
      occurred_at: string;
      outcome?: "followed" | "resisted" | "interrupted" | null;
      prop_key?: "desk" | "bookshelf" | "badge" | "cat_box" | "pot" | "rent_notice" | "chair" | "parcel" | "plant" | null;
      suggested_action?: string | null;
    };
    AfeiAwaySummary: {
      away_hours: number;
      current_version: number;
      items: Array<components["schemas"]["AfeiAwayItem"]>;
      quiet_line?: string | null;
      should_show: boolean;
      since_version?: number | null;
    };
    AfeiChapter: {
      code: string;
      day: number;
      event_id?: number | null;
      summary: string;
      title: string;
    };
    AfeiChatReply: {
      mode: "simulation";
      persona_version: string;
      source: components["schemas"]["AfeiChatSource"] | null;
      text: string;
      topic: "diary" | "today" | "yesterday" | "cat" | "job" | "wallet" | "personal" | "book" | "privacy" | "casual";
    };
    AfeiChatRequest: {
      message: string;
      previous_topic?: "diary" | "today" | "yesterday" | "cat" | "job" | "wallet" | "personal" | "book" | "privacy" | "casual" | null;
    };
    AfeiChatSource: {
      description: string;
      kind: "world" | "event" | "participation";
      occurred_at: string;
      record_id?: number | null;
    };
    AfeiContact: {
      key: "neighbor" | "clerk" | "landlord";
      last_line: string;
      name: string;
      stage: number;
    };
    AfeiEntry: {
      action: string;
      content: string;
      cost?: number | null;
      effects: {
      [key: string]: number;
    };
      expires_at?: string | null;
      id: number;
      occurred_at: string;
    };
    AfeiLifeRecap: {
      active_prop_count: number;
      age_days: number;
      balance: number;
      cat_stage: number;
      chapters: Array<components["schemas"]["AfeiChapter"]>;
      contacts: Array<components["schemas"]["AfeiContact"]>;
      highlights: Array<components["schemas"]["AfeiEntry"]>;
      job_title: string;
      occupation: string;
      residence: "studio" | "sunny";
      room_props: {
      [key: string]: components["schemas"]["AfeiRoomProp"];
    };
      shifts: number;
      study_sessions: number;
    };
    AfeiMe: {
      active_days: number;
      daily_limit: number;
      interaction_count: number;
      quota_date: string;
      remaining: number;
    };
    AfeiPage: {
      items: Array<components["schemas"]["AfeiEntry"]>;
      next_cursor: number | null;
    };
    AfeiPrivateMemory: {
      impression_summary?: string | null;
      nickname?: string | null;
      note?: string | null;
      updated_at?: string | null;
    };
    AfeiPrivateMemoryUpdate: {
      nickname?: string | null;
      note?: string | null;
    };
    AfeiPropEvent: {
      event?: components["schemas"]["AfeiEntry"] | null;
      prop: components["schemas"]["AfeiRoomProp"];
    };
    AfeiRequest: {
      action_type: "feed_noodles" | "feed_fruit" | "encourage" | "play" | "study" | "exercise" | "work" | "sleep" | "feast" | "book" | "startup" | "shim_desk" | "add_blanket" | "tend_plant";
      request_id: string;
    };
    AfeiResult: {
      me: components["schemas"]["AfeiMe"];
      receipt: components["schemas"]["AfeiEntry"];
      replayed: boolean;
      world: components["schemas"]["AfeiSnapshot"];
    };
    AfeiRoomProp: {
      event_id?: number | null;
      key: "desk" | "bookshelf" | "badge" | "cat_box" | "pot" | "rent_notice" | "chair" | "parcel" | "plant";
      label: string;
      state: string;
      updated_at?: string | null;
    };
    AfeiSnapshot: {
      account: components["schemas"]["AfeiAccount"];
      action_ends_at: string | null;
      action_line: string;
      action_started_at: string;
      age_days: number;
      attributes: {
      [key: string]: number;
    };
      balance: number;
      cat_stage: number;
      chapters?: Array<components["schemas"]["AfeiChapter"]>;
      contacts?: Array<components["schemas"]["AfeiContact"]>;
      current_action: string;
      last_tick_at: string;
      latest_event_id: number;
      occupation: string;
      recovering: boolean;
      residence?: "studio" | "sunny";
      room_props?: {
      [key: string]: components["schemas"]["AfeiRoomProp"];
    };
      server_time: string;
      version: number;
    };
    AfeiUpdate: {
      server_time: string;
      version: number;
      world: components["schemas"]["AfeiSnapshot"] | null;
    };
    AnalyticsBucket: {
      label: string;
      pageviews: number;
      visitors: number;
    };
    AnalyticsSiteRow: {
      name: "desk" | "forum" | "games" | "tools" | "ai-chat" | "chatroom" | "model-api";
      pageviews: number;
      visitors: number;
    };
    AnalyticsTotals: {
      bounces: number;
      pageviews: number;
      visitors: number;
      visits: number;
    };
    ApiKeyCreateRequest: {
      expires_at?: string | null;
      name: string;
      note?: string | null;
      owner_user_id?: string | null;
      scopes?: Array<string>;
    };
    ApiKeyCreateResponse: {
      api_key: components["schemas"]["ApiKeyResponse"];
      token: string;
    };
    ApiKeyResponse: {
      created_at: string;
      created_by_id?: string | null;
      disabled_at?: string | null;
      expires_at?: string | null;
      id: string;
      key_type: string;
      last_used_at?: string | null;
      name: string;
      note?: string | null;
      owner_user_id?: string | null;
      scopes: Array<string>;
      token_prefix: string;
      updated_at: string;
    };
    ApiResponse_AdminAnalyticsReport_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminCatalogCategoryResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminCatalogProjectResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminCatalogResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminCatalogSubmissionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminSystemOverviewResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AdminUserResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiAwaySummary_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiChatReply_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiLifeRecap_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiMe_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiPage_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiPrivateMemory_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiPropEvent_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiResult_: {
      [key: string]: unknown;
    };
    ApiResponse_AfeiUpdate_: {
      [key: string]: unknown;
    };
    ApiResponse_ApiKeyCreateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ApiKeyResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_AutomationAssistantOutput_: {
      [key: string]: unknown;
    };
    ApiResponse_BackupArtifactResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BackupRestoreResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_Board_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardDetailResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardFollowResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardInviteResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardMemberRemoveResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardMemberResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_BoardSettingsResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_bool_: {
      [key: string]: unknown;
    };
    ApiResponse_CandidateItem_: {
      [key: string]: unknown;
    };
    ApiResponse_CandidatePage_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogCategoryProjectsResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogOverviewResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogRatingStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogReviewEvidence_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogSubmissionCreateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_CatalogViewStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ChatSsoApproveResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ChatSsoExchangeResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ChatSsoStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_DailyReportProfileResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_DailyReportResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_DailyReportSessionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_dict_str__bool__: {
      [key: string]: unknown;
    };
    ApiResponse_dict_str__int__: {
      [key: string]: unknown;
    };
    ApiResponse_dict_str__str__: {
      [key: string]: unknown;
    };
    ApiResponse_DiscussionAnswer_: {
      [key: string]: unknown;
    };
    ApiResponse_DiscussionPlan_: {
      [key: string]: unknown;
    };
    ApiResponse_DjFeed_: {
      [key: string]: unknown;
    };
    ApiResponse_DjManage_: {
      [key: string]: unknown;
    };
    ApiResponse_DraftResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_EmailChangeStartResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_EmailDeliveryEventResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_EmailPreferenceResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_EventResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_EventRsvpResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ExtApproveResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ExternalIntegrationEventResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ExternalIntegrationResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ExternalWebhookResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ExtTokenResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FableSpaceAccessStatusResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FableSpaceAdminAccessRow_: {
      [key: string]: unknown;
    };
    ApiResponse_FableSpaceSsoExchangeResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FableSpaceSsoIntrospectResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FableSpaceSsoTicketResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FeedbackInbox_: {
      [key: string]: unknown;
    };
    ApiResponse_FeedbackItem_: {
      [key: string]: unknown;
    };
    ApiResponse_FlagResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ForumAnswer_: {
      [key: string]: unknown;
    };
    ApiResponse_ForumEvidence_: {
      [key: string]: unknown;
    };
    ApiResponse_FrontierNewsCollectResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FrontierNewsItemResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_FrontierNewsSourceResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_GalleryPage_: {
      [key: string]: unknown;
    };
    ApiResponse_GitHubIssuePreviewResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_HotListSnapshot_: {
      [key: string]: unknown;
    };
    ApiResponse_InboundEmailResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_int_: {
      [key: string]: unknown;
    };
    ApiResponse_InteractionStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_LifeQuote_: {
      [key: string]: unknown;
    };
    ApiResponse_LifeResult_: {
      [key: string]: unknown;
    };
    ApiResponse_list_AdminBackgroundJobLogResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_AdminBackgroundJobResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_AdminCatalogSubmissionResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_AdminEmailLogResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_AdminUserResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ApiKeyResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_AuditLogResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_BackupArtifactResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_BadgeResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_BoardResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_DailyReportResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_DjLink__: {
      [key: string]: unknown;
    };
    ApiResponse_list_DjMail__: {
      [key: string]: unknown;
    };
    ApiResponse_list_DraftResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_EventResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ExternalIntegrationEventResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ExternalIntegrationResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_FableSpaceAdminAccessRow__: {
      [key: string]: unknown;
    };
    ApiResponse_list_FantasyQuestion__: {
      [key: string]: unknown;
    };
    ApiResponse_list_FlagResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_FrontierNewsItemResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_FrontierNewsSourceResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ImmersiveTopicFeedItemResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_PluginResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_PluginUiExtensionResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_PostResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_PostRevisionResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_PrivateMessageTopicResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ReviewableResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_ScreenedRuleResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_SessionResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_SimilarTopicResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_SiteSettingResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_SpaceJournalItemResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_SpamActionResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_TagResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_Ticket__: {
      [key: string]: unknown;
    };
    ApiResponse_list_TopicResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_UserActivityItemResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_UserDirectoryResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_UserRelationshipUserResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_WebhookDeliveryResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_list_WebhookEndpointResponse__: {
      [key: string]: unknown;
    };
    ApiResponse_LoginResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ManagedPage_: {
      [key: string]: unknown;
    };
    ApiResponse_ManagedShare_: {
      [key: string]: unknown;
    };
    ApiResponse_MigrationExportResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_MigrationImportResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ModerationActionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ModerationAdviceResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_MyBoardInvitesResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_NotificationListResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_NotificationReadResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_OAuthProviderResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PasswordResetStartResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PerformanceReport_: {
      [key: string]: unknown;
    };
    ApiResponse_PhoneSignupSendResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PluginResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PollResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PortraitDeck_: {
      [key: string]: unknown;
    };
    ApiResponse_PostResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PostRevisionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PrivacyActionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PrivateMessageTopicResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PublicApiDocsResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PublicSiteSettingsResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_PushSubscriptionStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_RegistrationStartResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ResearchReceiptPage_: {
      [key: string]: unknown;
    };
    ApiResponse_ResearchSubscriptionList_: {
      [key: string]: unknown;
    };
    ApiResponse_RetentionPolicyResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ReviewableBulkDecisionResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_ReviewableResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_RunDetail_: {
      [key: string]: unknown;
    };
    ApiResponse_RunPage_: {
      [key: string]: unknown;
    };
    ApiResponse_ScreenedRuleResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SeoMetaResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SharedTemplate_: {
      [key: string]: unknown;
    };
    ApiResponse_SignupReadiness_: {
      [key: string]: unknown;
    };
    ApiResponse_SignupTokenPair_: {
      [key: string]: unknown;
    };
    ApiResponse_SimilarPlan_: {
      [key: string]: unknown;
    };
    ApiResponse_SimilarResult_: {
      [key: string]: unknown;
    };
    ApiResponse_SiteSettingResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceJournalCommentPage_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceJournalCommentResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceJournalItemResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceLedgerItemResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceMyWorkspaceResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpacePublicProfileResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_SpaceSettingResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_str_: {
      [key: string]: unknown;
    };
    ApiResponse_Ticket_: {
      [key: string]: unknown;
    };
    ApiResponse_TodoSnapshot_: {
      [key: string]: unknown;
    };
    ApiResponse_TokenPair_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicAiSummaryResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicLifecycleResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicLocalizationResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicNotificationLevelResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicReadStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TopicResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TwoFactorRecoveryCodesResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_TwoFactorSetupResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UnifiedAccessResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UnifiedAuthorizeResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UnifiedLogoutResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UnifiedLogoutTicketResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UnifiedStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_Union_DraftResponse__NoneType__: {
      [key: string]: unknown;
    };
    ApiResponse_Union_WeatherCity__NoneType__: {
      [key: string]: unknown;
    };
    ApiResponse_Union_WishTreeMine__NoneType__: {
      [key: string]: unknown;
    };
    ApiResponse_UploadResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UserCitySnapshot_: {
      [key: string]: unknown;
    };
    ApiResponse_UserProfileResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UserPublic_: {
      [key: string]: unknown;
    };
    ApiResponse_UserRelationshipStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_UserStatusResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_VoteStateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_WebDocument_: {
      [key: string]: unknown;
    };
    ApiResponse_WebhookEndpointCreateResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_WebhookEndpointResponse_: {
      [key: string]: unknown;
    };
    ApiResponse_WishItemPublic_: {
      [key: string]: unknown;
    };
    ApiResponse_WishTreeMine_: {
      [key: string]: unknown;
    };
    ApiResponse_WishTreePublic_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowCapabilities_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowDetail_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowInfo_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowLaunchResult_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowPage_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowPreview_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkflowRevisionPage_: {
      [key: string]: unknown;
    };
    ApiResponse_WorkspaceConfigSnapshot_: {
      [key: string]: unknown;
    };
    ApiResponse_WritingResult_: {
      [key: string]: unknown;
    };
    AuditLogResponse: {
      action: string;
      actor_id?: string | null;
      actor_name?: string | null;
      board_id?: string | null;
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      id: string;
      target_id: string;
      target_type: string;
    };
    AutomationAssistantInput: {
      confirmed: true;
      mode: "draft" | "failure" | "impact";
      model: string;
      request_id: string;
      text: string;
    };
    AutomationAssistantOutput: {
      definition?: components["schemas"]["WorkflowDefinition"] | null;
      explanation: string;
    };
    BackupArtifactResponse: {
      byte_size?: number | null;
      completed_at?: string | null;
      created_at: string;
      created_by_id?: string | null;
      created_by_name?: string | null;
      failure_reason?: string | null;
      filename: string;
      id: string;
      kind: string;
      metadata: {
      [key: string]: unknown;
    };
      sha256?: string | null;
      status: string;
      storage_backend: string;
      storage_key?: string | null;
      updated_at: string;
    };
    BackupCreateRequest: {
      include_uploads?: boolean;
    };
    BackupRestoreRequest: {
      confirmation: string;
    };
    BackupRestoreResponse: {
      backup_id: string;
      message: string;
      restore_supported: boolean;
      status: "validated";
      verified_checksum: boolean;
    };
    BadgeGrantRequest: {
      badge_slug: string;
      note?: string | null;
    };
    BadgeResponse: {
      active: boolean;
      category: string;
      created_at: string;
      description: string;
      icon: string;
      id: string;
      name: string;
      slug: string;
      trust_level_required: number;
      updated_at: string;
    };
    BadgeRevokeRequest: {
      reason?: string | null;
    };
    Board: {
      enabled: boolean;
      generated_at: string;
      items: Array<components["schemas"]["Entry"]>;
      network: boolean;
      slots: Array<"10:00" | "14:00" | "18:00">;
    };
    BoardCreateRequest: {
      allowed_tags?: Array<string>;
      color?: string;
      default_notification_level?: "muted" | "normal" | "tracking" | "watching";
      default_sort?: "latest" | "hot" | "top";
      description: string;
      name: string;
      parent_board_id?: string | null;
      parent_board_slug?: string | null;
      post_template?: string | null;
      required_tags?: Array<string>;
      slug: string;
      visibility?: "public" | "private" | "unlisted";
    };
    BoardDetailResponse: {
      allowed_tags?: Array<string>;
      avatar_url?: string | null;
      can_create_topic?: boolean;
      child_boards?: Array<components["schemas"]["BoardResponse"]>;
      color: string;
      created_at: string;
      default_notification_level: "muted" | "normal" | "tracking" | "watching";
      default_sort: "latest" | "hot" | "top";
      description: string;
      follower_count: number;
      id: string;
      is_following?: boolean;
      latest_topics: Array<components["schemas"]["TopicResponse"]>;
      name: string;
      name_localizations?: {
      [key: string]: string;
    };
      notification_level?: "muted" | "normal" | "tracking" | "watching" | null;
      owner_id?: string | null;
      parent_board_id?: string | null;
      parent_board_name?: string | null;
      parent_board_slug?: string | null;
      post_count: number;
      post_template?: string | null;
      required_tags?: Array<string>;
      slug: string;
      topic_count: number;
      updated_at: string;
      visibility: string;
    };
    BoardFollowRequest: {
      notification_level?: "muted" | "normal" | "tracking" | "watching" | null;
    };
    BoardFollowResponse: {
      board_id: string;
      board_slug: string;
      follower_count: number;
      following: boolean;
      notification_level: "muted" | "normal" | "tracking" | "watching" | null;
      role: string | null;
    };
    BoardInviteCreateRequest: {
      board_id: string;
      username: string;
    };
    BoardInviteResponse: {
      board_color: string;
      board_description: string;
      board_id: string;
      board_name: string;
      board_slug: string;
      created_at: string;
      expires_at?: string | null;
      id: string;
      invitee_id: string;
      invitee_name: string;
      inviter_id: string;
      inviter_name: string;
      responded_at?: string | null;
      status: string;
      updated_at: string;
    };
    BoardMemberRemoveResponse: {
      board_id: string;
      removed: boolean;
      username: string;
    };
    BoardMemberResponse: {
      joined_at: string;
      notification_level: "muted" | "normal" | "tracking" | "watching";
      role: string;
      user_id: string;
      username: string;
    };
    BoardMemberUpdateRequest: {
      notification_level?: "muted" | "normal" | "tracking" | "watching" | null;
      role: "follower" | "moderator";
    };
    BoardResponse: {
      allowed_tags?: Array<string>;
      avatar_url?: string | null;
      can_create_topic?: boolean;
      color: string;
      created_at: string;
      default_notification_level: "muted" | "normal" | "tracking" | "watching";
      default_sort: "latest" | "hot" | "top";
      description: string;
      follower_count: number;
      id: string;
      is_following?: boolean;
      name: string;
      name_localizations?: {
      [key: string]: string;
    };
      notification_level?: "muted" | "normal" | "tracking" | "watching" | null;
      owner_id?: string | null;
      parent_board_id?: string | null;
      parent_board_name?: string | null;
      parent_board_slug?: string | null;
      post_count: number;
      post_template?: string | null;
      required_tags?: Array<string>;
      slug: string;
      topic_count: number;
      updated_at: string;
      visibility: string;
    };
    BoardSettingsResponse: {
      board: components["schemas"]["BoardResponse"];
      members: Array<components["schemas"]["BoardMemberResponse"]>;
    };
    BoardSettingsUpdateRequest: {
      allowed_tags?: Array<string>;
      default_notification_level?: "muted" | "normal" | "tracking" | "watching";
      default_sort?: "latest" | "hot" | "top";
      parent_board_id?: string | null;
      parent_board_slug?: string | null;
      post_template?: string | null;
      required_tags?: Array<string>;
    };
    Body_draft_api_v1_admin_dongjing_draft_post: {
      data: string;
      image?: string | null;
    };
    Body_send_feedback_api_v1_feedback_post: {
      data: string;
      image?: string | null;
    };
    Body_submit_api_v1_dongjing_submit_post: {
      data: string;
      image?: string | null;
    };
    Body_submit_catalog_project_api_v1_catalog_submissions_post: {
      author_name?: string | null;
      category_name: string;
      contact?: string | null;
      cover?: string | null;
      project_name: string;
      url: string;
    };
    Body_upload_avatar_api_v1_uploads_avatar_post: {
      file: string;
    };
    Body_upload_file_api_v1_uploads_post: {
      file: string;
      kind?: "post_attachment" | "avatar" | "catalog_icon" | "space_image";
    };
    CandidateItem: {
      after_data: {
      [key: string]: string;
    };
      before_data: {
      [key: string]: string;
    } | null;
      created_at: string;
      id: string;
      item_key: string;
      job_id: string;
      note: string;
      reviewed_at: string | null;
      reviewed_by_id: string | null;
      source: "games" | "game_origins" | "covers" | "toolbox" | "hot_lists" | "project_versions" | "project_licenses" | "sites" | "community" | "selection";
      status: "pending" | "needs_evidence" | "approved" | "rejected";
      version: number;
      workflow_id: string;
      workflow_version: number;
    };
    CandidatePage: {
      items: Array<components["schemas"]["CandidateItem"]>;
      next_before: string | null;
    };
    CandidatePreview: {
      after_data: {
      [key: string]: string;
    };
      before_data: {
      [key: string]: string;
    } | null;
      item_key: string;
    };
    CandidateReview: {
      expected_version: number;
      note: string;
      status: "pending" | "needs_evidence" | "approved" | "rejected";
    };
    CatalogAiDimensionResponse: {
      key: string;
      label: string;
      score: number | null;
      weight: number;
    };
    CatalogAiRatingResponse: {
      assessment_id: string;
      dimensions: Array<components["schemas"]["CatalogAiDimensionResponse"]>;
      evaluated_at: string | null;
      game_version: string | null;
      label: "AI评分";
      limitations: Array<string>;
      play_scope: {
      [key: string]: components["schemas"]["JsonValue"];
    };
      reported_review_date: string | null;
      reported_timezone: string | null;
      rule_version: string;
      score: number | null;
      source_kind: "independent_ai" | "user_accepted_external_ai";
      weight_version: string;
    };
    CatalogCategoryCreateRequest: {
      icon_upload_id?: string | null;
      is_visible?: boolean;
      name: string;
      slug: string;
      sort_order?: number;
    };
    CatalogCategoryProjectsResponse: {
      category_id: string;
      category_slug: string;
      has_more: boolean;
      next_cursor: string | null;
      projects: Array<components["schemas"]["CatalogPublicProjectResponse"]>;
      total: number;
    };
    CatalogCategoryResponse: {
      icon_url: string | null;
      id: string;
      name: string;
      projects: Array<components["schemas"]["CatalogProjectResponse"]>;
      slug: string;
    };
    CatalogCategoryUpdateRequest: {
      icon_upload_id?: string | null;
      is_visible?: boolean | null;
      name?: string | null;
      slug?: string | null;
      sort_order?: number | null;
    };
    CatalogHeroResponse: {
      next_offset: number | null;
      projects: Array<components["schemas"]["CatalogPublicProjectResponse"]>;
      total: number;
    };
    CatalogOverviewCategoryResponse: {
      icon_url: string | null;
      id: string;
      name: string;
      slug: string;
      total: number;
    };
    CatalogOverviewResponse: {
      categories: Array<components["schemas"]["CatalogOverviewCategoryResponse"]>;
      hero: components["schemas"]["CatalogHeroResponse"];
    };
    CatalogProjectCreateRequest: {
      author_name?: string | null;
      author_url?: string | null;
      category_id: string;
      description?: string | null;
      icon_upload_id?: string | null;
      is_visible?: boolean;
      kind: "external" | "internal";
      name: string;
      slug: string;
      sort_order?: number;
      url: string;
    };
    CatalogProjectResponse: {
      ai_rating?: components["schemas"]["CatalogAiRatingResponse"] | null;
      author_name: string | null;
      author_url: string | null;
      average_score: number | null;
      created_at: string;
      description: string | null;
      icon_url: string | null;
      id: string;
      kind: "external" | "internal";
      my_score: number | null;
      name: string;
      rating_count: number;
      rating_score_sum: number;
      slug: string;
      url: string;
      view_count?: number;
    };
    CatalogProjectUpdateRequest: {
      author_name?: string | null;
      author_url?: string | null;
      category_id?: string | null;
      description?: string | null;
      icon_upload_id?: string | null;
      is_visible?: boolean | null;
      kind?: "external" | "internal" | null;
      name?: string | null;
      slug?: string | null;
      sort_order?: number | null;
      url?: string | null;
    };
    CatalogPublicProjectResponse: {
      ai_rating?: components["schemas"]["CatalogAiRatingResponse"] | null;
      author_name: string | null;
      author_url: string | null;
      average_score: number | null;
      category_slug: string;
      created_at: string;
      description: string | null;
      icon_url: string | null;
      id: string;
      kind: "external" | "internal";
      my_score: null;
      name: string;
      rating_count: number;
      rating_score_sum: number;
      slug: string;
      url: string;
      view_count?: number;
    };
    CatalogRatingCreateRequest: {
      score: number;
    };
    CatalogRatingStateResponse: {
      average_score: number | null;
      my_score: number | null;
      project_id: string;
      rating_count: number;
      rating_score_sum: number;
    };
    CatalogResponse: {
      categories: Array<components["schemas"]["CatalogCategoryResponse"]>;
    };
    CatalogReviewEvidence: {
      matches: Array<components["schemas"]["CatalogReviewMatch"]>;
      submission_id: string;
    };
    CatalogReviewMatch: {
      address: "same" | "variant" | "route" | "different";
      category: string;
      id: string;
      name: string;
      same_name: boolean;
      source: "catalog" | "hidden" | "pending" | "rejected";
    };
    CatalogSubmissionCreateResponse: {
      id: string;
      status: "pending" | "approved" | "rejected";
    };
    CatalogSubmissionReviewRequest: {
      decision: "approve" | "reject";
    };
    CatalogViewStateResponse: {
      project_id: string;
      view_count: number;
    };
    ChangePasswordRequest: {
      current_password: string;
      new_password: string;
    };
    ChatSsoApproveRequest: {
      interaction_id: string;
    };
    ChatSsoApproveResponse: {
      approval_code: string;
      finish_url: string;
      interaction_id: string;
    };
    ChatSsoExchangeRequest: {
      approval_code: string;
      client_id: string;
      interaction_id: string;
    };
    ChatSsoExchangeResponse: {
      active: boolean;
      auth_expires_at: number | null;
      binding_id: string;
      email?: string | null;
      email_verified?: boolean;
      name: string;
      phone_verified?: boolean;
      role?: "user" | "moderator" | "admin" | null;
      sub: string | null;
      unified_browser?: boolean;
      username: string;
    };
    ChatSsoStateRequest: {
      binding_id: string;
      client_id: string;
    };
    ChatSsoStateResponse: {
      active: boolean;
      auth_expires_at: number | null;
      binding_id: string;
      email?: string | null;
      email_verified?: boolean;
      name?: string | null;
      phone_verified?: boolean;
      role?: "user" | "moderator" | "admin" | null;
      sub: string | null;
      unified_browser?: boolean;
      username?: string | null;
    };
    CityPreference: {
      city_id: number;
      city_name: string;
      country?: string | null;
      location_source: "ip" | "browser" | "manual";
      province?: string | null;
    };
    CloudTodo: {
      completed?: Array<string>;
      content: string;
      day: string;
      done?: boolean;
      id: string;
      note?: string;
      reminders?: Array<number | string>;
      repeat?: "none" | "daily" | "weekly" | "monthly";
      snooze?: {
      [key: string]: number;
    };
      time?: string | null;
    };
    ContainerPoint: {
      at: string;
      containers: Array<components["schemas"]["ContainerUsage"]>;
    };
    ContainerUsage: {
      cpu: number;
      memory_mb: number;
      name: string;
      project: "main" | "tools" | "chat" | "newapi" | "tavern" | "shared";
    };
    DailyReportInput: {
      extra_work?: Array<string>;
      recurring_work?: Array<string>;
      risks?: Array<string>;
      style?: "concise" | "detailed" | "result" | "process";
      tomorrow_plan?: Array<string>;
      work_date: string;
    };
    DailyReportMessageResponse: {
      content: string;
      created_at: string;
      id: string;
      preference_suggestion?: string | null;
      role: "user" | "assistant";
      sequence: number;
    };
    DailyReportPreferenceAcceptRequest: {
      expected_version: number;
      requirement: string;
    };
    DailyReportProfileResponse: {
      ai_enabled: boolean;
      custom_prompt: string;
      model_name: string;
      preferences: {
      [key: string]: unknown;
    };
      privacy_notice: string;
      prompt_version: number;
      provider_mode: "ai" | "local_fallback";
      updated_at: string;
    };
    DailyReportProfileUpdateRequest: {
      custom_prompt: string;
      expected_version: number;
    };
    DailyReportResponse: {
      content: string;
      created_at: string;
      id: string;
      input: components["schemas"]["DailyReportInput"];
      model_name: string;
      prompt_version: number;
      session_id: string;
      updated_at: string;
      work_date: string;
    };
    DailyReportSessionConfirmRequest: {
      content: string;
      expected_version: number;
    };
    DailyReportSessionFollowupRequest: {
      current_content?: string | null;
      expected_version: number;
      message: string;
    };
    DailyReportSessionResponse: {
      created_at: string;
      current_draft: string;
      id: string;
      input: components["schemas"]["DailyReportInput"];
      messages: Array<components["schemas"]["DailyReportMessageResponse"]>;
      model_name: string;
      prompt_version: number;
      provider_mode: "ai" | "local_fallback";
      status: "active" | "confirmed";
      updated_at: string;
      version: number;
      work_date: string;
    };
    DailyReportSessionStartRequest: {
      extra_work?: Array<string>;
      recurring_work?: Array<string>;
      risks?: Array<string>;
      style?: "concise" | "detailed" | "result" | "process";
      tomorrow_plan?: Array<string>;
      work_date: string;
    };
    Decision: {
      decision: "approve" | "cancel";
    };
    DiscussionAnswer: {
      part: number;
      revision: string;
      summary: components["schemas"]["DiscussionPoint"];
      topic_id: string;
      views: Array<components["schemas"]["DiscussionPoint"]>;
    };
    DiscussionPart: {
      count: number;
      end: number;
      fragment: boolean;
      start: number;
    };
    DiscussionPlan: {
      model?: string | null;
      parts: Array<components["schemas"]["DiscussionPart"]>;
      post_count: number;
      reader_id: string;
      revision: string;
      topic_id: string;
    };
    DiscussionPoint: {
      floor: number;
      post_id: string;
      quote: string;
      text: string;
    };
    DiscussionRequest: {
      confirmed: boolean;
      model: string;
      part: number;
      request_id: string;
      revision: string;
    };
    DjAdminItem: {
      answer: string;
      attribution: string;
      context: string;
      cut: number;
      favorites: number;
      id: string;
      issue: number;
      kind: string;
      permission: string;
      position: number;
      prompt: string;
      reads: number;
      redacted: boolean;
      source: string;
      status: string;
      title: string;
      updated_at: string;
      votes: number;
    };
    DjChoice: {
      action: "wear" | "remove" | "reject";
      badge: string;
    };
    DjFeed: {
      account_id: string | null;
      badges: {
      [key: string]: number;
    };
      claim: {
      [key: string]: number;
    } | null;
      guest_retired: boolean;
      issue: number | null;
      issues: Array<components["schemas"]["DjIssue"]>;
      items: Array<components["schemas"]["DjItem"]>;
      reactions: {
      [key: string]: components["schemas"]["DjState"];
    };
      trails: {
      [key: string]: Array<{
      [key: string]: string | number;
    }>;
    };
      wearing: string;
    };
    DjIssue: {
      average: number | null;
      issue: number;
      rated: number;
      revealed: number;
      total: number;
    };
    DjItem: {
      answer: string;
      attribution: string;
      context: string;
      cut: number;
      id: string;
      issue: number;
      kind: string;
      position: number;
      prompt: string;
      source: string;
      title: string;
      updated_at: string;
    };
    DjLink: {
      id: string;
      issue: number;
      title: string;
    };
    DjMail: {
      created_at: string;
      has_image?: boolean;
      id: string;
      item_id: string | null;
      kind: string;
      note: string;
      reason: string;
      source: string;
      status: string;
    };
    DjManage: {
      inbox: Array<components["schemas"]["DjMail"]>;
      items: Array<components["schemas"]["DjAdminItem"]>;
    };
    DjPublish: {
      status: "published" | "hidden";
      version: string;
    };
    DjReaction: {
      action: "reveal" | "score" | "favorite";
      favorite?: boolean | null;
      item_id: string;
      score?: number | null;
    };
    DjReport: {
      item_id: string;
      reason: string;
    };
    DjReview: {
      reason: string;
      status: "approved" | "rejected" | "supplement" | "resolved";
    };
    DjState: {
      counts?: Array<number> | null;
      favorite?: boolean;
      revealed?: boolean;
      score?: number | null;
    };
    DraftResponse: {
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      draft_type: string;
      id: string;
      target_id: string;
      target_type: string;
      updated_at: string;
      user_id: string;
      version: number;
    };
    DraftSaveRequest: {
      data?: {
      [key: string]: unknown;
    };
      draft_type: string;
      target_id?: string;
      target_type: string;
      version?: number;
    };
    EmailChangeConfirmRequest: {
      token: string;
    };
    EmailChangeRequest: {
      new_email: string;
      password: string;
    };
    EmailChangeStartResponse: {
      email: string;
      expires_in_seconds: number;
    };
    EmailDeliveryEventResponse: {
      created_at: string;
      email: string;
      event_type: string;
      id: string;
      kind?: string | null;
      provider_message_id?: string | null;
      reason?: string | null;
      user_id?: string | null;
    };
    EmailDeliveryWebhookRequest: {
      email: string;
      event_type: "delivered" | "bounce" | "complaint" | "dropped";
      kind?: string | null;
      payload?: {
      [key: string]: unknown;
    };
      provider_message_id?: string | null;
      reason?: string | null;
    };
    EmailPreferenceResponse: {
      delivery_status: string;
      digest_frequency: string;
      disabled_reason?: string | null;
      email_enabled: boolean;
      last_digest_sent_at?: string | null;
      notify_board_new_topic: boolean;
      notify_liked: boolean;
      notify_mentioned: boolean;
      notify_replied: boolean;
      notify_topic_new_post: boolean;
      quiet_hours_end?: number | null;
      quiet_hours_start?: number | null;
      updated_at: string;
    };
    EmailPreferenceUpdateRequest: {
      digest_frequency?: "off" | "daily" | "weekly" | null;
      email_enabled?: boolean | null;
      notify_board_new_topic?: boolean | null;
      notify_liked?: boolean | null;
      notify_mentioned?: boolean | null;
      notify_replied?: boolean | null;
      notify_topic_new_post?: boolean | null;
      quiet_hours_end?: number | null;
      quiet_hours_start?: number | null;
    };
    Entry: {
      actions?: Array<"review" | "prepare" | "publish" | "rollback" | "repair" | "refresh">;
      controlled?: boolean;
      entry: string;
      group: string;
      heartbeat?: string | null;
      key: string;
      label: string;
      latest?: components["schemas"]["RunSummary"] | null;
      mode: "channel" | "interval" | "event" | "host" | "offline" | "project" | "cache" | "source" | "retired";
      next_at?: string | null;
      note: string;
      observation?: components["schemas"]["Observation"] | null;
      origin?: "host" | "actions" | "desktop" | null;
      owner: string;
      schedule: string;
      slots?: Array<"10:00" | "14:00" | "18:00"> | null;
      source?: "games" | "game_origins" | "covers" | "toolbox" | "hot_lists" | "project_versions" | "project_licenses" | "sites" | "community" | "selection" | null;
      stale?: boolean;
      task?: string | null;
      ticket?: components["schemas"]["Ticket"] | null;
      version?: number;
    };
    ErrorPayload: {
      code: string;
      details?: {
      [key: string]: unknown;
    };
      message: string;
    };
    ErrorResponse: {
      error: components["schemas"]["ErrorPayload"];
    };
    EventCreateRequest: {
      capacity?: number | null;
      description?: string | null;
      end_at: string;
      location?: string | null;
      reminder_minutes_before?: number;
      rsvp_deadline?: string | null;
      start_at: string;
      timezone?: string;
      title: string;
      topic_id?: string | null;
    };
    EventLifecycleRequest: {
      status: "scheduled" | "canceled";
    };
    EventResponse: {
      capacity?: number | null;
      created_at: string;
      created_by_id: string;
      description?: string | null;
      end_at: string;
      going_count: number;
      id: string;
      location?: string | null;
      my_rsvp_status?: string | null;
      reminder_minutes_before: number;
      rsvp_deadline?: string | null;
      start_at: string;
      status: "scheduled" | "canceled";
      timezone: string;
      title: string;
      topic_id?: string | null;
    };
    EventRsvpRequest: {
      status?: "going" | "canceled";
    };
    EventRsvpResponse: {
      reminder_sent_at?: string | null;
      status: string;
      user_id: string;
      username: string;
    };
    ExtApproveRequest: {
      client_id: string;
      code_challenge: string;
      code_challenge_method: string;
      expected_sub: string;
      redirect_uri: string;
      state: string;
    };
    ExtApproveResponse: {
      code: string;
      redirect_url: string;
    };
    ExternalIntegrationEventResponse: {
      action?: string | null;
      created_at: string;
      event_id: string;
      event_type: string;
      external_url?: string | null;
      id: string;
      last_error?: string | null;
      linked_resource_id?: string | null;
      linked_resource_type?: string | null;
      max_retries: number;
      next_retry_at?: string | null;
      processed_at?: string | null;
      provider: string;
      retry_count: number;
      signature_valid: boolean;
      status: string;
      title?: string | null;
      updated_at: string;
    };
    ExternalIntegrationResponse: {
      config: {
      [key: string]: unknown;
    };
      enabled: boolean;
      issues: Array<string>;
      last_checked_at?: string | null;
      last_error?: string | null;
      provider: string;
      required_config: Array<string>;
      status: "disabled" | "healthy" | "misconfigured" | "error" | string;
      updated_at?: string | null;
    };
    ExternalIntegrationUpdateRequest: {
      config?: {
      [key: string]: unknown;
    };
      enabled?: boolean;
    };
    ExternalWebhookResponse: {
      event_id: string;
      event_type: string;
      processed: boolean;
      provider: string;
      retry_count?: number;
      status: string;
    };
    ExtExchangeRequest: {
      client_id: string;
      code: string;
      code_verifier: string;
      redirect_uri: string;
    };
    ExtGrantRequest: {
      grant_id: string;
    };
    ExtTokenResponse: {
      access_token: string;
      default_model: string;
      display_name: string;
      expires_at: number;
      grant_id: string;
      sub: string;
    };
    FableSpaceAccessGrantUpdateRequest: {
      access_level: "access" | "creator" | "operator" | "admin";
      expires_at?: string | null;
    };
    FableSpaceAccessStatusResponse: {
      access_allowed: boolean;
      access_level?: "access" | "creator" | "operator" | "admin" | null;
      authorization_version: number;
      capabilities: Array<string>;
      expires_at?: string | null;
    };
    FableSpaceAdminAccessRow: {
      access_allowed: boolean;
      access_level?: "access" | "creator" | "operator" | "admin" | null;
      account_status: string;
      authorization_version: number;
      avatar_url?: string | null;
      capabilities: Array<string>;
      created_at?: string | null;
      display_name?: string | null;
      email: string | null;
      expires_at?: string | null;
      forum_role: string;
      granted_by_id?: string | null;
      granted_by_name?: string | null;
      revoked_at?: string | null;
      updated_at?: string | null;
      user_id: string;
      username: string;
    };
    FableSpaceSsoExchangeRequest: {
      code: string;
    };
    FableSpaceSsoExchangeResponse: {
      access_expires_at?: string | null;
      access_level: string;
      authorization_version: number;
      capabilities: Array<string>;
      user: components["schemas"]["FableSpaceSsoUser"];
    };
    FableSpaceSsoIntrospectRequest: {
      user_id: string;
    };
    FableSpaceSsoIntrospectResponse: {
      access_expires_at?: string | null;
      access_level?: string | null;
      account_status?: string | null;
      active: boolean;
      authorization_version: number;
      capabilities: Array<string>;
      user?: components["schemas"]["FableSpaceSsoUser"] | null;
    };
    FableSpaceSsoTicketResponse: {
      expires_in_seconds: number;
      redirect_url: string;
    };
    FableSpaceSsoUser: {
      avatar_url?: string | null;
      display_name?: string | null;
      id: string;
      locale: string;
      role: string;
      username: string;
    };
    FantasyQuestion: {
      options: Array<string>;
      title: string;
    };
    FeedbackInbox: {
      items: Array<components["schemas"]["FeedbackItem"]>;
      next_cursor: string | null;
    };
    FeedbackItem: {
      content: string;
      created_at: string;
      email: string | null;
      handler_id: string | null;
      has_image: boolean;
      id: string;
      kind: "bug" | "suggestion" | "other";
      note: string;
      page: "desk" | "games" | "circle" | "tools" | "chat" | "tavern" | "api" | "dongjing" | "life" | "wish" | "account" | "main" | null;
      status: "pending" | "processing" | "resolved";
      updated_at: string;
      version: number;
    };
    FeedbackUpdate: {
      note: string;
      status: "pending" | "processing" | "resolved";
      version: number;
    };
    FlagCreateRequest: {
      detail?: string | null;
      reason?: "spam" | "harassment" | "off_topic" | "private_info" | "other";
      target_id: string;
      target_type: "topic" | "post";
    };
    FlagResponse: {
      board_id: string;
      created_at: string;
      detail?: string | null;
      id: string;
      reason: string;
      reporter_id: string;
      reporter_name: string;
      resolution_note?: string | null;
      resolved_at?: string | null;
      resolved_by_id?: string | null;
      status: string;
      target: components["schemas"]["ModerationTargetResponse"];
      target_id: string;
      target_type: string;
      updated_at: string;
    };
    FlagStatusUpdateRequest: {
      resolution_note?: string | null;
      status: "pending" | "resolved" | "rejected";
    };
    ForumAnswer: {
      claims: Array<components["schemas"]["ForumClaim"]>;
      revision: string;
    };
    ForumAsk: {
      confirmed: boolean;
      model: string;
      request_id: string;
      revision: string;
      selection: components["schemas"]["ForumSelection"];
    };
    ForumCitation: {
      post_id: string;
      quote: string;
    };
    ForumClaim: {
      citations: Array<components["schemas"]["ForumCitation"]>;
      game_id?: string | null;
      kind: "accepted" | "opinion" | "disputed";
      text: string;
    };
    ForumEvidence: {
      games?: Array<components["schemas"]["ForumGame"]>;
      model?: string | null;
      reader_id: string;
      revision: string;
      sources: Array<components["schemas"]["ForumSource"]>;
    };
    ForumGame: {
      average_score?: number | null;
      category: string;
      description: string | null;
      id: string;
      kind: "internal" | "external";
      name: string;
      rating_count?: number;
      url: string;
    };
    ForumQuestion: {
      author?: string | null;
      board?: string | null;
      games?: boolean;
      question: string;
      tag?: string | null;
    };
    ForumSelection: {
      game_ids?: Array<string>;
      post_ids: Array<string>;
      query: components["schemas"]["ForumQuestion"];
    };
    ForumSource: {
      accepted: boolean;
      excerpt: string;
      floor: number;
      post_id: string;
      slug: string;
      title: string;
      topic_id: string;
    };
    FrontierNewsCollectResponse: {
      created_count: number;
      error_count: number;
      queued_count: number;
      skipped_count: number;
      source_count: number;
    };
    FrontierNewsItemQueueRequest: {
      note?: string | null;
    };
    FrontierNewsItemResponse: {
      ai_error?: string | null;
      ai_key_points: Array<string>;
      ai_model_name?: string | null;
      ai_processed_at?: string | null;
      ai_review_suggestion?: string | null;
      ai_risk_flags: Array<string>;
      ai_summary_zh?: string | null;
      ai_title_zh?: string | null;
      ai_why_it_matters?: string | null;
      author_names: Array<string>;
      canonical_url: string;
      created_at: string;
      external_id: string;
      id: string;
      item_type: string;
      published_at?: string | null;
      review_note?: string | null;
      reviewable_id?: string | null;
      reviewed_at?: string | null;
      reviewed_by_id?: string | null;
      reviewed_by_name?: string | null;
      score: number;
      source_id: string;
      source_name?: string | null;
      status: string;
      suggested_tags: Array<string>;
      summary?: string | null;
      title: string;
      topic_id?: string | null;
      updated_at: string;
    };
    FrontierNewsSourceCreateRequest: {
      config?: {
      [key: string]: unknown;
    };
      enabled?: boolean;
      fetch_interval_minutes?: number;
      key: string;
      kind: "rss" | "arxiv" | "hacker_news" | "github_search" | "xai_news" | "arena_leaderboard" | "news_html_index";
      name: string;
      trust_level?: number;
      url: string;
    };
    FrontierNewsSourceResponse: {
      config: {
      [key: string]: unknown;
    };
      created_at: string;
      enabled: boolean;
      fetch_interval_minutes: number;
      id: string;
      key: string;
      kind: string;
      last_checked_at?: string | null;
      last_error?: string | null;
      name: string;
      trust_level: number;
      updated_at: string;
      url: string;
    };
    FrontierNewsSourceUpdateRequest: {
      config?: {
      [key: string]: unknown;
    } | null;
      enabled?: boolean | null;
      fetch_interval_minutes?: number | null;
      name?: string | null;
      trust_level?: number | null;
      url?: string | null;
    };
    GalleryItem: {
      code: string;
      template: components["schemas"]["SplitTemplate"] | components["schemas"]["WordsTemplate"];
    };
    GalleryPage: {
      items: Array<components["schemas"]["GalleryItem"]>;
      next_before_id: string | null;
    };
    GitHubIssuePreviewResponse: {
      number: number;
      owner: string;
      repo: string;
      source: "webhook_cache" | "parsed_url";
      state?: string | null;
      title: string;
      url: string;
    };
    HideContentRequest: {
      note?: string | null;
    };
    HostPoint: {
      at: string;
      cpu: number;
      disk_pct: number;
      memory_pct: number;
      read_bps: number | null;
      received_bps: number | null;
      sent_bps: number | null;
      write_bps: number | null;
    };
    HotListItem: {
      hot_value?: string;
      rank: number;
      tag?: string;
      title: string;
      url: string;
    };
    HotListSnapshot: {
      items: Array<components["schemas"]["HotListItem"]>;
      label: string;
      site_url: string;
      source: string;
      stale?: boolean;
      updated_at: string;
    };
    HTTPValidationError: {
      detail?: Array<components["schemas"]["ValidationError"]>;
    };
    ImmersiveTopicFeedItemResponse: {
      lead_post?: components["schemas"]["PostResponse"] | null;
      read_state: components["schemas"]["TopicReadStateResponse"];
      topic: components["schemas"]["TopicResponse"];
    };
    InboundEmailResponse: {
      created_at: string;
      from_email: string;
      id: string;
      post_id?: string | null;
      provider_message_id?: string | null;
      reason?: string | null;
      status: string;
      topic_id?: string | null;
      user_id?: string | null;
    };
    InboundEmailWebhookRequest: {
      from_email: string;
      payload?: {
      [key: string]: unknown;
    };
      post_id?: string | null;
      provider_message_id?: string | null;
      raw_md: string;
      topic_id?: string | null;
    };
    InteractionStateResponse: {
      active: boolean;
      count: number;
      target_id: string;
      target_type: "post" | "topic";
    };
    JsonValue: unknown;
    LifeIdentity: {
      gift: string;
      home: string;
      job: string;
      motto: string;
      name: string;
      next_scenes: Array<string>;
      species: string;
      story: string;
      universe: string;
    };
    LifeQuote: {
      owner: string;
      quota: number;
      quote_id: string;
    };
    LifeResult: {
      card: components["schemas"]["LifeIdentity"] | null;
      day: string;
      image: string;
    };
    LiveContainer: {
      cpu: number;
      memory_mb: number;
      name: string;
      project: "main" | "tools" | "chat" | "newapi" | "tavern" | "shared";
      state: "unhealthy" | "healthy" | "starting" | "running" | "unknown" | "stale";
      updated_at: string;
    };
    LoginRequest: {
      account: string;
      password: string;
    };
    LoginResponse: {
      access_token?: string | null;
      challenge_token?: string | null;
      refresh_token?: string | null;
      session_id?: string | null;
      token_type?: string;
      two_factor_required?: boolean;
      user?: components["schemas"]["UserPublic"] | null;
    };
    ManagedPage: {
      can_review: boolean;
      items: Array<components["schemas"]["ManagedShare"]>;
      next_before_id: string | null;
    };
    ManagedShare: {
      code: string;
      created_at: string;
      revoked_at: string | null;
      state: "unlisted" | "pending" | "approved" | "rejected";
      template: components["schemas"]["SplitTemplate"] | components["schemas"]["WordsTemplate"];
    };
    MigrationBoardRecord: {
      color?: string;
      description?: string;
      name: string;
      slug: string;
    };
    MigrationExportResponse: {
      boards: Array<{
      [key: string]: unknown;
    }>;
      exported_at: string;
      posts: Array<{
      [key: string]: unknown;
    }>;
      tags: Array<{
      [key: string]: unknown;
    }>;
      topics: Array<{
      [key: string]: unknown;
    }>;
      users: Array<{
      [key: string]: unknown;
    }>;
    };
    MigrationImportRequest: {
      boards?: Array<components["schemas"]["MigrationBoardRecord"]>;
      posts?: Array<components["schemas"]["MigrationPostRecord"]>;
      source?: string;
      topics?: Array<components["schemas"]["MigrationTopicRecord"]>;
      users?: Array<components["schemas"]["MigrationUserRecord"]>;
    };
    MigrationImportResponse: {
      created: number;
      dry_run: boolean;
      errors: number;
      rows: Array<components["schemas"]["MigrationRowResult"]>;
      skipped: number;
      source: string;
      updated: number;
    };
    MigrationPostRecord: {
      author_username: string;
      board_slug: string;
      created_at?: string | null;
      post_number: number;
      raw_md: string;
      topic_external_id?: string | null;
      topic_slug?: string | null;
    };
    MigrationRowResult: {
      action: "created" | "updated" | "skipped" | "error" | string;
      key: string;
      message: string;
      resource: "user" | "board" | "topic" | "post" | "tag" | string;
    };
    MigrationTopicRecord: {
      author_username: string;
      board_slug: string;
      created_at?: string | null;
      external_id?: string | null;
      raw_md?: string;
      slug?: string | null;
      tags?: Array<string>;
      title: string;
    };
    MigrationUserRecord: {
      display_name?: string | null;
      email: string;
      is_persona?: boolean;
      persona_kind?: "editorial" | "automation" | "fictional" | null;
      username: string;
    };
    ModelPolicy: {
      default_model: string;
      models: Array<string>;
      todo_draft_enabled?: boolean;
      vision_models?: Array<string>;
    };
    ModerationActionResponse: {
      hidden: boolean;
      status?: string | null;
      target_id: string;
      target_type: string;
    };
    ModerationAdviceRequest: {
      raw_text: string;
      reason?: string | null;
      target_type?: "topic" | "post" | "profile" | "message" | string;
      title?: string | null;
    };
    ModerationAdviceResponse: {
      auto_action_allowed?: boolean;
      cost_units: number;
      reasons: Array<string>;
      requires_human_review?: boolean;
      risk_level: "low" | "medium" | "high";
      suggested_actions: Array<string>;
      summary: string;
    };
    ModerationTargetResponse: {
      author_id: string;
      author_name: string;
      board_id: string;
      board_name: string;
      board_slug: string;
      excerpt: string;
      hidden: boolean;
      post_number?: number | null;
      target_id: string;
      target_type: string;
      title: string;
      topic_id?: string | null;
      topic_slug?: string | null;
    };
    MyBoardInvitesResponse: {
      managed: Array<components["schemas"]["BoardInviteResponse"]>;
      owned_boards: Array<components["schemas"]["BoardResponse"]>;
      received: Array<components["schemas"]["BoardInviteResponse"]>;
    };
    NotificationListResponse: {
      notifications: Array<components["schemas"]["NotificationResponse"]>;
      unread_count: number;
    };
    NotificationReadRequest: {
      ids?: Array<string> | null;
    };
    NotificationReadResponse: {
      unread_count: number;
      updated_count: number;
    };
    NotificationResponse: {
      actor_id?: string | null;
      actor_name?: string | null;
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      id: string;
      post_id?: string | null;
      read_at?: string | null;
      topic_id?: string | null;
      type: string;
    };
    OAuthProviderResponse: {
      providers: Array<string>;
    };
    Observation: {
      last_at?: string | null;
      next_at?: string | null;
      revision?: string | null;
      run?: string | null;
      status: "enabled" | "disabled" | "running" | "pending" | "healthy" | "failed" | "unknown" | "succeeded";
    };
    PasswordResetConfirmRequest: {
      email?: string | null;
      new_password: string;
      token: string;
    };
    PasswordResetRequest: {
      email: string;
    };
    PasswordResetStartResponse: {
      expires_in_seconds: number;
      ok?: boolean;
    };
    PerformanceAlert: {
      min: number;
      name: string;
      triggered: boolean;
      value: number;
    };
    PerformanceReport: {
      alerts: Array<components["schemas"]["PerformanceAlert"]>;
      checked_at: string;
      container_trend: Array<components["schemas"]["ContainerPoint"]>;
      containers: Array<components["schemas"]["LiveContainer"]>;
      host_trend: Array<components["schemas"]["HostPoint"]>;
      interval_minutes: number;
      latest: components["schemas"]["HostPoint"] | null;
      stale: boolean;
      status: "up" | "down" | "pending" | "paused";
      unmapped: number;
    };
    PhoneResetRequest: {
      challenge: string;
      code: string;
      new_password: string;
      phone: string;
    };
    PhoneSignupRequest: {
      challenge: string;
      code: string;
      password: string;
      phone: string;
      username: string;
    };
    PhoneSignupSendRequest: {
      phone: string;
    };
    PhoneSignupSendResponse: {
      challenge: string;
      expires_in_seconds: number;
      resend_after_seconds: number;
    };
    PluginResponse: {
      config?: {
      [key: string]: unknown;
    };
      description: string;
      enabled: boolean;
      events: Array<string>;
      id: string;
      name: string;
      ui_extensions: Array<components["schemas"]["PluginUiExtensionResponse"]>;
      version: string;
    };
    PluginUiExtensionResponse: {
      component: string;
      description: string;
      key: string;
      plugin_id: string;
      props?: {
      [key: string]: unknown;
    };
      slot: string;
      title: string;
    };
    PluginUpdateRequest: {
      config?: {
      [key: string]: unknown;
    };
      enabled: boolean;
    };
    PollCreateRequest: {
      closes_at?: string | null;
      multiple_choice?: boolean;
      options: Array<string>;
      question: string;
    };
    PollOptionResponse: {
      id: string;
      label: string;
      position: number;
      vote_count: number;
    };
    PollResponse: {
      closed: boolean;
      closes_at?: string | null;
      created_at: string;
      id: string;
      multiple_choice: boolean;
      options: Array<components["schemas"]["PollOptionResponse"]>;
      question: string;
      selected_option_ids?: Array<string>;
      topic_id: string;
      total_votes: number;
      updated_at: string;
    };
    PollVoteRequest: {
      option_ids?: Array<string>;
    };
    PortraitDeck: {
      known: {
      [key: string]: string;
    };
      limit: number;
      owner: string;
      questions: Array<components["schemas"]["PortraitQuestion"]>;
    };
    PortraitQuestion: {
      key: string;
      options: Array<string>;
      slot: string;
      title: string;
      when: {
      [key: string]: Array<string>;
    };
    };
    PostCreateRequest: {
      parent_post_id?: string | null;
      raw_md: string;
    };
    PostResponse: {
      accepted_answer?: boolean;
      author_avatar_url?: string | null;
      author_is_persona: boolean;
      author_level: number;
      author_name: string;
      author_persona_kind: "editorial" | "automation" | "fictional" | null;
      author_role: string;
      author_trust_level: number;
      author_trust_level_label: string;
      cooked_html: string;
      created_at: string;
      deleted_at?: string | null;
      id: string;
      like_count: number;
      liked_by_me?: boolean;
      my_vote?: number;
      parent_id?: string | null;
      post_number: number;
      raw_md: string;
      reply_count: number;
      share_url: string;
      topic_id: string;
      updated_at: string;
      user_id: string;
      vote_count?: number;
      vote_score?: number;
    };
    PostRevisionResponse: {
      cooked_html: string;
      created_at: string;
      edit_reason?: string | null;
      editor_id?: string | null;
      editor_name?: string | null;
      id: string;
      post_id: string;
      raw_md: string;
      restored_from_revision_id?: string | null;
      summary: string;
      topic_id: string;
      version_number: number;
    };
    PostRevisionRestoreRequest: {
      reason?: string | null;
    };
    PostUpdateRequest: {
      edit_reason?: string | null;
      raw_md: string;
    };
    PrivacyActionRequest: {
      reason?: string | null;
    };
    PrivacyActionResponse: {
      anonymized: boolean;
      anonymized_logs?: number;
      deleted_daily_report_data?: number;
      deleted_drafts?: number;
      deleted_email_codes?: number;
      deleted_notifications?: number;
      deleted_recovery_codes?: number;
      deleted_security_tokens?: number;
      deleted_uploads?: number;
      disabled_api_keys?: number;
      disabled_webhooks?: number;
      email: string;
      reason?: string | null;
      removed_board_invitations?: number;
      removed_board_memberships?: number;
      removed_private_message_participations?: number;
      removed_relationships?: number;
      retained_uploads?: number;
      revoked_sessions?: number;
      status: string;
      user_id: string;
      username: string;
    };
    PrivateMessageCreateRequest: {
      participant_usernames: Array<string>;
      raw_md: string;
      title: string;
    };
    PrivateMessageParticipantResponse: {
      last_read_post_number: number;
      muted: boolean;
      role: string;
      user_id: string;
      username: string;
    };
    PrivateMessageTopicResponse: {
      participants: Array<components["schemas"]["PrivateMessageParticipantResponse"]>;
      topic: components["schemas"]["TopicResponse"];
      unread: boolean;
    };
    PublicApiDocsResponse: {
      api_version: string;
      authentication: {
      [key: string]: string;
    };
      compatibility_policy: {
      [key: string]: unknown;
    };
      error_shape: {
      [key: string]: unknown;
    };
      examples?: Array<components["schemas"]["PublicApiExample"]>;
      openapi_url: string;
      pagination: {
      [key: string]: unknown;
    };
    };
    PublicApiExample: {
      request: {
      [key: string]: unknown;
    };
      response: {
      [key: string]: unknown;
    };
      title: string;
    };
    PublicSiteSettingsResponse: {
      settings: {
      [key: string]: unknown;
    };
      updated_at?: string | null;
    };
    PushSubscriptionKeys: {
      auth: string;
      p256dh: string;
    };
    PushSubscriptionRequest: {
      endpoint: string;
      keys: components["schemas"]["PushSubscriptionKeys"];
      user_agent?: string | null;
    };
    PushSubscriptionResponse: {
      created_at: string;
      disabled_at?: string | null;
      enabled: boolean;
      endpoint_excerpt: string;
      id: string;
      last_sent_at?: string | null;
      updated_at: string;
      user_agent?: string | null;
    };
    PushSubscriptionStateResponse: {
      preference_hint?: string;
      subscription?: components["schemas"]["PushSubscriptionResponse"] | null;
      supported?: boolean;
    };
    Receipt: {
      count?: number | null;
      result: "succeeded" | "failed" | "skipped";
      revision?: string | null;
      run?: string | null;
    };
    RefreshRequest: {
      refresh_token: string;
    };
    RegisterRequest: {
      email: string;
      password: string;
      username: string;
    };
    RegistrationStartResponse: {
      dev_verification_code?: string | null;
      email: string;
      expires_in_seconds: number;
      resend_after_seconds: number;
      verification_required?: boolean;
    };
    Request: {
      action: "review" | "prepare" | "publish" | "rollback" | "repair" | "refresh";
      batch: string;
    };
    ResearchReceiptPage: {
      items: Array<components["schemas"]["ResearchReceiptView"]>;
      next_before_id: string | null;
    };
    ResearchReceiptView: {
      checked_at: string | null;
      email: "not_requested" | "queued" | "sending" | "accepted" | "skipped" | "unknown";
      email_at: string | null;
      finding: "queued" | "running" | "baseline" | "unchanged" | "changed" | "already_seen" | "source_unread" | "quota_exhausted" | "obsolete";
      id: string;
      previous: components["schemas"]["ResearchReleaseView"] | null;
      release: components["schemas"]["ResearchReleaseView"] | null;
      scheduled_at: string;
      source_issue: "missing" | "rate_limited" | "restricted" | "redirect" | "unreachable" | "timed_out" | "oversize" | "invalid_release" | "interrupted" | null;
    };
    ResearchReleaseView: {
      published_at: string;
      tag: string;
      url: string;
    };
    ResearchSchedule: {
      frequency?: "daily" | "weekly";
      local_time?: string;
      timezone?: string;
      weekday?: number | null;
    };
    ResearchSubscriptionList: {
      email_available: boolean;
      items: Array<components["schemas"]["ResearchSubscriptionView"]>;
    };
    ResearchSubscriptionPlan: {
      checks_per_month?: number;
      delivery?: "inbox" | "inbox_email";
      repository: string;
      schedule?: components["schemas"]["ResearchSchedule"];
    };
    ResearchSubscriptionView: {
      checks_used: number;
      id: string;
      latest: components["schemas"]["ResearchReleaseView"] | null;
      next_at: string | null;
      plan: components["schemas"]["ResearchSubscriptionPlan"];
      revision: string;
      status: "active" | "paused" | "cancelled";
    };
    ResendVerificationRequest: {
      email: string;
    };
    RetentionPolicyResponse: {
      account_deletion_mode: string;
      export_redaction: string;
      removed_private_data: string;
      retained_content: string;
      upload_retention: string;
      user_export_available: boolean;
    };
    ReviewableAppealRequest: {
      reason: string;
    };
    ReviewableBulkDecisionRequest: {
      action: "approve" | "reject" | "hide" | "delete" | "silence" | "escalate";
      note?: string | null;
      reviewable_ids: Array<string>;
    };
    ReviewableBulkDecisionResponse: {
      action: "approve" | "reject" | "hide" | "delete" | "silence" | "escalate";
      processed_count: number;
      requested_count: number;
      reviewables: Array<components["schemas"]["ReviewableResponse"]>;
    };
    ReviewableDecisionRequest: {
      action: "approve" | "reject" | "hide" | "delete" | "silence" | "escalate";
      note?: string | null;
    };
    ReviewableEventResponse: {
      actor_id?: string | null;
      actor_name?: string | null;
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      event: string;
      from_status?: string | null;
      id: string;
      note?: string | null;
      to_status?: string | null;
    };
    ReviewableResponse: {
      appeal_available?: boolean;
      assigned_at?: string | null;
      assigned_to_id?: string | null;
      assigned_to_name?: string | null;
      board_id?: string | null;
      board_name?: string | null;
      created_at: string;
      created_by_id?: string | null;
      created_by_name?: string | null;
      data: {
      [key: string]: unknown;
    };
      events?: Array<components["schemas"]["ReviewableEventResponse"]>;
      flag_id?: string | null;
      id: string;
      post_id?: string | null;
      priority: number;
      resolved_at?: string | null;
      resolved_by_id?: string | null;
      resolved_by_name?: string | null;
      source: string;
      source_summary: string;
      status: string;
      target_id?: string | null;
      target_type?: string | null;
      target_user_id?: string | null;
      target_user_name?: string | null;
      topic_id?: string | null;
      type: string;
      updated_at: string;
    };
    RunDetail: {
      events: Array<components["schemas"]["RunEvent"]>;
      older_events_omitted: boolean;
      run: components["schemas"]["RunSummary"];
      steps: Array<components["schemas"]["WorkflowStep"]>;
    };
    RunEvent: {
      at: string;
      attempt: number | null;
      event: string;
      id: string;
      reason: string | null;
      retry_at: string | null;
    };
    RunPage: {
      items: Array<components["schemas"]["RunSummary"]>;
      next_before: string | null;
    };
    RunSummary: {
      attempts: number;
      channel: string | null;
      created_at: string;
      finished_at: string | null;
      id: string;
      locked_at: string | null;
      max_attempts: number;
      metrics: {
      [key: string]: number;
    };
      outcome: string | null;
      queue: string;
      reason: string | null;
      run_at: string;
      status: string;
      task: string;
      topic_id: string | null;
      trigger: string | null;
      workflow_id: string | null;
      workflow_version: number | null;
    };
    SavedCity: {
      city_id: number;
      city_name: string;
      country?: string | null;
      location_source: "ip" | "browser" | "manual";
      location_updated_at: string;
      province?: string | null;
    };
    ScreenedRuleCreateRequest: {
      action?: "block" | "silence";
      kind: "email" | "ip" | "url";
      note?: string | null;
      value: string;
    };
    ScreenedRuleResponse: {
      action: string;
      active: boolean;
      created_at: string;
      created_by_id?: string | null;
      created_by_name?: string | null;
      id: string;
      kind: string;
      note?: string | null;
      updated_at: string;
      value: string;
    };
    SelectionEntry: {
      category?: string;
      state?: "priority" | "alternative" | "hold" | "reject" | "unreviewed";
      title: string;
      url: string;
    };
    SeoMetaResponse: {
      canonical_url: string;
      description: string;
      og_description: string;
      og_title: string;
      og_type?: string;
      og_url: string;
      robots?: string;
      title: string;
      twitter_card?: string;
    };
    SessionResponse: {
      created_at: string;
      current?: boolean;
      id: string;
      ip_address: string | null;
      last_seen_at: string;
      revoked_at?: string | null;
      user_agent: string | null;
    };
    SharedTemplate: {
      template: components["schemas"]["SplitTemplate"] | components["schemas"]["WordsTemplate"];
    };
    SignupReadiness: {
      state: "pending" | "ready" | "failed" | "unavailable";
      subject: string;
    };
    SignupTokenPair: {
      access_token: string;
      platform_accounts_pending?: boolean;
      refresh_token: string;
      session_id?: string | null;
      token_type?: string;
      user: components["schemas"]["UserPublic"];
    };
    SimilarComparison: {
      confirmed: boolean;
      model: string;
      request_id: string;
      revision: string;
      selection: components["schemas"]["SimilarSelection"];
    };
    SimilarPlan: {
      model: string;
      reader_id: string;
      revision: string;
    };
    SimilarResult: {
      quote: string;
      reason: string;
      relation: "same" | "related" | "different" | "uncertain";
      revision: string;
    };
    SimilarSelection: {
      source_revision: string;
      title: string;
      topic_id: string;
    };
    SimilarTopicResponse: {
      accepted_floor?: number | null;
      board_name: string;
      board_slug: string;
      excerpt: string;
      id: string;
      matched_terms: Array<string>;
      revision: string;
      score: number;
      slug: string;
      title: string;
    };
    SimilarTopicsRequest: {
      limit?: number;
      raw_md?: string;
      tags?: Array<string>;
      title: string;
    };
    SiteSettingResponse: {
      category: string;
      created_at: string;
      data_type: string;
      description: string;
      id: string;
      key: string;
      public: boolean;
      updated_at: string;
      updated_by_id?: string | null;
      updated_by_name?: string | null;
      value: unknown;
    };
    SiteSettingUpdateRequest: {
      value: unknown;
    };
    SlotChange: {
      slots: Array<"10:00" | "14:00" | "18:00">;
      version: number;
    };
    SpaceChecklistItem: {
      done?: boolean;
      id: string;
      text: string;
    };
    SpaceJournalAuthorBrief: {
      avatar_url?: string | null;
      current_status?: string;
      display_name?: string | null;
      id: string;
      level?: number;
      username: string;
    };
    SpaceJournalCommentAuthor: {
      avatar_url?: string | null;
      current_status?: string;
      display_name?: string | null;
      id: string;
      is_persona: boolean;
      level?: number;
      persona_kind: "editorial" | "automation" | "fictional" | null;
      username: string;
    };
    SpaceJournalCommentCreateRequest: {
      content: string;
    };
    SpaceJournalCommentPage: {
      items: Array<components["schemas"]["SpaceJournalCommentResponse"]>;
      next_before: string | null;
    };
    SpaceJournalCommentResponse: {
      author: components["schemas"]["SpaceJournalCommentAuthor"];
      can_delete: boolean;
      content: string;
      created_at: string;
      entry_id: string;
      id: string;
    };
    SpaceJournalCreateRequest: {
      card_theme?: "paper" | "sky" | "mint" | "sunset" | "lavender" | "grid";
      checklist?: Array<components["schemas"]["SpaceChecklistItem"]>;
      content: string;
      entry_date: string;
      is_pinned?: boolean;
      ledger_snapshot?: {
      [key: string]: unknown;
    } | null;
      location?: string;
      media_urls?: Array<string>;
      mood?: "" | "happy" | "focused" | "calm" | "cozy" | "inspired" | "tired" | "rainy" | "celebrate";
      tags?: Array<string>;
      title?: string;
      unlock_at?: string | null;
      visibility?: "public" | "friends" | "private";
      weather?: "" | "sunny" | "cloudy" | "breezy" | "rainy" | "snowy" | "night";
    };
    SpaceJournalItemResponse: {
      author?: components["schemas"]["SpaceJournalAuthorBrief"] | null;
      card_theme: string;
      checklist: Array<{
      [key: string]: unknown;
    }>;
      content: string;
      created_at: string;
      entry_date: string;
      id: string;
      is_locked?: boolean;
      is_pinned: boolean;
      ledger_snapshot?: {
      [key: string]: unknown;
    } | null;
      likes_count?: number;
      location: string;
      media_urls: Array<string>;
      mood: string;
      reactions?: {
      [key: string]: number;
    };
      tags: Array<string>;
      title: string;
      unlock_at?: string | null;
      updated_at: string;
      user_id: string;
      visibility: string;
      weather: string;
    };
    SpaceJournalReactRequest: {
      kind: "hug" | "spark" | "toast" | "party";
    };
    SpaceJournalUpdateRequest: {
      card_theme?: "paper" | "sky" | "mint" | "sunset" | "lavender" | "grid" | null;
      checklist?: Array<components["schemas"]["SpaceChecklistItem"]> | null;
      content?: string | null;
      entry_date?: string | null;
      is_pinned?: boolean | null;
      ledger_snapshot?: {
      [key: string]: unknown;
    } | null;
      location?: string | null;
      media_urls?: Array<string> | null;
      mood?: "" | "happy" | "focused" | "calm" | "cozy" | "inspired" | "tired" | "rainy" | "celebrate" | null;
      tags?: Array<string> | null;
      title?: string | null;
      unlock_at?: string | null;
      visibility?: "public" | "friends" | "private" | null;
      weather?: "" | "sunny" | "cloudy" | "breezy" | "rainy" | "snowy" | "night" | null;
    };
    SpaceLedgerCategoryBreakdown: {
      amount_cents: number;
      category: string;
      count: number;
      ratio_percent: number;
    };
    SpaceLedgerCreateRequest: {
      amount_cents: number;
      category?: "dining" | "coffee" | "gaming" | "shopping" | "transit" | "entertainment" | "housing" | "salary" | "other";
      entry_date: string;
      kind?: "expense" | "income";
      note?: string;
      payment_method?: "wechat" | "alipay" | "card" | "cash";
    };
    SpaceLedgerItemResponse: {
      amount_cents: number;
      category: string;
      created_at: string;
      entry_date: string;
      id: string;
      kind: string;
      note: string;
      payment_method: string;
      updated_at: string;
      user_id: string;
    };
    SpaceLedgerMonthlySummary: {
      category_breakdown?: Array<components["schemas"]["SpaceLedgerCategoryBreakdown"]>;
      entry_count?: number;
      month: string;
      monthly_budget_cents?: number;
      total_expense_cents?: number;
      total_income_cents?: number;
    };
    SpaceMyWorkspaceResponse: {
      journals: Array<components["schemas"]["SpaceJournalItemResponse"]>;
      ledger_entries: Array<components["schemas"]["SpaceLedgerItemResponse"]>;
      ledger_summary: components["schemas"]["SpaceLedgerMonthlySummary"];
      settings: components["schemas"]["SpaceSettingResponse"];
    };
    SpacePublicProfileResponse: {
      avatar_url?: string | null;
      bio?: string | null;
      cover_preset?: string;
      current_status?: string;
      display_name?: string | null;
      journals?: Array<components["schemas"]["SpaceJournalItemResponse"]>;
      public_journal_count?: number;
      space_subtitle?: string;
      space_title?: string;
      user_id: string;
      username: string;
    };
    SpaceSettingResponse: {
      cover_preset?: "aurora" | "sunset" | "meadow" | "paper" | "starlight";
      current_status?: string;
      monthly_budget_cents?: number;
      space_subtitle?: string;
      space_title?: string;
      user_id: string;
    };
    SpaceSettingUpdateRequest: {
      cover_preset?: "aurora" | "sunset" | "meadow" | "paper" | "starlight";
      current_status?: string;
      monthly_budget_cents?: number;
      space_subtitle?: string;
      space_title?: string;
    };
    SpamActionResponse: {
      action: string;
      created_at: string;
      data: {
      [key: string]: unknown;
    };
      email?: string | null;
      id: string;
      ip_address?: string | null;
      kind: string;
      reason: string;
      screened_rule_id?: string | null;
      updated_at: string;
      url?: string | null;
      user_id?: string | null;
      username?: string | null;
    };
    SplitTemplate: {
      budget: boolean;
      byDay: boolean;
      chart: boolean;
      kind: "split";
      version: number;
    };
    TagResponse: {
      id: string;
      name: string;
      slug: string;
      topic_count: number;
    };
    TextBlock: {
      text: string;
      type: "heading" | "paragraph";
    };
    Ticket: {
      action: "review" | "prepare" | "publish" | "rollback" | "repair" | "refresh";
      batch: string;
      claimed_at: string | null;
      created_at: string;
      finished_at: string | null;
      id: string;
      job_id?: string | null;
      receipt: components["schemas"]["Receipt"] | null;
      status: string;
      task: string;
    };
    TodoChange: {
      expected_revision: string;
      items: Array<components["schemas"]["CloudTodo"]>;
      preferences: components["schemas"]["TodoPreferences"];
    };
    TodoDevice: {
      current: boolean;
      device: string;
      enabled: boolean;
      label: string;
    };
    TodoDeviceChange: {
      action: "subscribe" | "disable" | "test";
      device: string;
      subscription?: components["schemas"]["PushSubscriptionRequest"] | null;
    };
    TodoDraft: {
      items: Array<components["schemas"]["TodoItem"]>;
    };
    TodoItem: {
      content: string;
      date: string | null;
      reminder_quote?: string | null;
      reminders?: Array<number | string> | null;
      repeat?: "none" | "daily" | "weekly" | "monthly";
      time?: string | null;
    };
    TodoPreferences: {
      advance?: number | null;
      all_day?: string;
      email?: boolean;
      timezone: string;
    };
    TodoSnapshot: {
      devices: Array<components["schemas"]["TodoDevice"]>;
      email_available: boolean;
      items: Array<components["schemas"]["CloudTodo"]>;
      preferences: components["schemas"]["TodoPreferences"] | null;
      push_key: string | null;
      revision: string;
    };
    TokenPair: {
      access_token: string;
      refresh_token: string;
      session_id?: string | null;
      token_type?: string;
      user: components["schemas"]["UserPublic"];
    };
    TopicAiSummaryResponse: {
      cost_units: number;
      generated_at: string;
      key_points: Array<string>;
      key_post_ids: Array<string>;
      model_name: string;
      refreshed_by_id?: string | null;
      summary: string;
      topic_id: string;
      updated_at: string;
    };
    TopicCreateRequest: {
      featured?: boolean;
      pinned?: boolean;
      poll?: components["schemas"]["PollCreateRequest"] | null;
      raw_md: string;
      tags?: Array<string>;
      title: string;
    };
    TopicLifecycleRequest: {
      note?: string | null;
      pinned?: boolean | null;
      status?: "open" | "closed" | "archived" | null;
    };
    TopicLifecycleResponse: {
      audit_action: string;
      moved_post_count?: number;
      source_topic?: components["schemas"]["TopicResponse"] | null;
      target_topic: components["schemas"]["TopicResponse"];
    };
    TopicLocalizationResponse: {
      available_locales?: Array<string>;
      fallback_title: string;
      fallback_used: boolean;
      locale: string;
      title: string;
      topic_id: string;
    };
    TopicLocalizationUpdateRequest: {
      title?: string | null;
    };
    TopicMergeRequest: {
      note?: string | null;
      target_topic_id: string;
    };
    TopicMoveRequest: {
      board_id?: string | null;
      board_slug?: string | null;
      note?: string | null;
    };
    TopicNotificationLevelRequest: {
      notification_level: "muted" | "normal" | "tracking" | "watching";
    };
    TopicNotificationLevelResponse: {
      last_read_post_number: number;
      notification_level: "muted" | "normal" | "tracking" | "watching";
      topic_id: string;
    };
    TopicReadStateRequest: {
      last_read_post_number?: number | null;
    };
    TopicReadStateResponse: {
      highest_post_number: number;
      last_read_post_number: number;
      notification_level: "muted" | "normal" | "tracking" | "watching";
      read: boolean;
      topic_id: string;
      unread_count: number;
    };
    TopicResponse: {
      accepted_answer_post_id?: string | null;
      answer_mode?: boolean;
      author_avatar_url?: string | null;
      author_id: string;
      author_is_persona: boolean;
      author_level: number;
      author_name: string;
      author_persona_kind: "editorial" | "automation" | "fictional" | null;
      author_role: string;
      author_trust_level: number;
      author_trust_level_label: string;
      board_color: string;
      board_id: string;
      board_name: string;
      board_slug: string;
      board_visibility: string;
      bookmark_count?: number;
      bookmarked_by_me?: boolean;
      created_at: string;
      excerpt: string;
      featured: boolean;
      hot_score: number;
      id: string;
      last_posted_at: string;
      like_count: number;
      liked_by_me?: boolean;
      merged_into_topic_id?: string | null;
      my_vote?: number;
      pinned: boolean;
      poll?: components["schemas"]["PollResponse"] | null;
      reply_count: number;
      share_url: string;
      slug: string;
      solved_at?: string | null;
      solved_by_id?: string | null;
      status: string;
      tags: Array<string>;
      title: string;
      title_localizations?: {
      [key: string]: string;
    };
      topic_type: string;
      updated_at: string;
      view_count: number;
      visibility: string;
      vote_count?: number;
      vote_score?: number;
    };
    TopicSolutionRequest: {
      post_id?: string | null;
    };
    TopicSplitRequest: {
      board_id?: string | null;
      board_slug?: string | null;
      note?: string | null;
      post_ids: Array<string>;
      title: string;
    };
    TwoFactorDisableRequest: {
      code: string;
      password: string;
    };
    TwoFactorEnableRequest: {
      code: string;
      secret: string;
    };
    TwoFactorLoginVerifyRequest: {
      challenge_token: string;
      code: string;
    };
    TwoFactorRecoveryCodesResponse: {
      recovery_codes: Array<string>;
    };
    TwoFactorSetupRequest: {
      password: string;
    };
    TwoFactorSetupResponse: {
      otpauth_url: string;
      secret: string;
    };
    UnifiedAccessResponse: {
      access_token: string;
      auth_epoch?: string | null;
      authenticated: boolean;
      expires_in: number;
      session_id: string;
      subject?: string | null;
      token_type?: string;
      user: components["schemas"]["UserPublic"];
    };
    UnifiedAuthorizeRequest: {
      client_id: "parallellines-circle" | "parallellines-games" | "parallellines-admin";
      code_challenge: string;
      code_challenge_method: "S256";
      redirect_uri: string;
      state: string;
    };
    UnifiedAuthorizeResponse: {
      redirect_url: string;
    };
    UnifiedBootstrapRequest: {
      replace?: boolean;
    };
    UnifiedBridgeLogoutRequest: {
      binding_id: string;
      client_id: "parallellines-chat";
      return_uri: string;
    };
    UnifiedExchangeRequest: {
      client_id: "parallellines-circle" | "parallellines-games" | "parallellines-admin";
      code: string;
      code_verifier: string;
      redirect_uri: string;
    };
    UnifiedLogoutRequest: {
      ticket?: string | null;
    };
    UnifiedLogoutResponse: {
      auth_epoch?: string | null;
      authenticated: boolean;
      ok?: boolean;
      return_url?: string | null;
      subject?: string | null;
    };
    UnifiedLogoutTicketRequest: {
      return_uri: string;
    };
    UnifiedLogoutTicketResponse: {
      expires_in: number;
      logout_url: string;
    };
    UnifiedStateResponse: {
      auth_epoch?: string | null;
      authenticated: boolean;
      subject?: string | null;
    };
    UploadResponse: {
      byte_size: number;
      created_at: string;
      id: string;
      is_image: boolean;
      kind: string;
      media_type: string;
      original_filename: string;
      status: string;
      url: string;
    };
    UserActivityItemResponse: {
      created_at: string;
      excerpt: string;
      id: string;
      post_number?: number | null;
      topic_id: string;
      topic_slug: string;
      topic_title: string;
      type: "post" | "liked_topic" | "liked_post" | "bookmarked_topic" | "bookmarked_post";
    };
    UserBadgeResponse: {
      badge_id: string;
      badge_slug: string;
      category: string;
      description: string;
      granted_at: string;
      granted_by_id?: string | null;
      icon: string;
      id: string;
      name: string;
      note?: string | null;
      revoke_reason?: string | null;
      revoked_at?: string | null;
      revoked_by_id?: string | null;
      source_id?: string | null;
      source_type: string;
    };
    UserCitySnapshot: {
      city: components["schemas"]["SavedCity"] | null;
      user_id: string;
    };
    UserCityUpdate: {
      city: components["schemas"]["CityPreference"] | null;
      expected_updated_at: string | null;
    };
    UserDirectoryResponse: {
      avatar_url?: string | null;
      created_at: string;
      display_name?: string | null;
      id: string;
      is_persona: boolean;
      last_seen_at?: string | null;
      level: number;
      persona_kind: "editorial" | "automation" | "fictional" | null;
      points_balance: number;
      post_count: number;
      role: string;
      topic_count: number;
      trust_level: number;
      trust_level_label: string;
      username: string;
    };
    UserProfileResponse: {
      avatar_url?: string | null;
      badges?: Array<components["schemas"]["UserBadgeResponse"]>;
      bio?: string | null;
      can_edit?: boolean;
      created_at: string;
      display_name?: string | null;
      experience_to_next_level: number;
      experience_total: number;
      follower_count: number;
      following_count: number;
      id: string;
      is_persona: boolean;
      level: number;
      level_progress_percent: number;
      location?: string | null;
      persona_kind: "editorial" | "automation" | "fictional" | null;
      points_balance: number;
      post_count: number;
      profile_visibility: string;
      role: string;
      show_activity: boolean;
      status: string;
      topic_count: number;
      trust_level: number;
      trust_level_label: string;
      username: string;
      website_url?: string | null;
    };
    UserProfileUpdateRequest: {
      bio?: string | null;
      display_name?: string | null;
      interface_theme?: "system" | "light" | "colorful" | null;
      locale?: "zh-CN" | "en-US" | null;
      location?: string | null;
      profile_visibility?: "public" | "members" | "private" | null;
      show_activity?: boolean | null;
      website_url?: string | null;
    };
    UserPublic: {
      avatar_url?: string | null;
      bio?: string | null;
      created_at: string;
      display_name?: string | null;
      email: string | null;
      experience_to_next_level: number;
      experience_total: number;
      id: string;
      interface_theme: string;
      level: number;
      level_progress_percent: number;
      locale: string;
      location?: string | null;
      points_balance: number;
      profile_visibility: string;
      role: string;
      show_activity: boolean;
      status: string;
      trust_level: number;
      trust_level_label: string;
      two_factor_enabled: boolean;
      username: string;
      website_url?: string | null;
    };
    UserRelationshipStateResponse: {
      blocked: boolean;
      followed_by: boolean;
      following: boolean;
      ignored: boolean;
      target_user_id: string;
      target_username: string;
    };
    UserRelationshipUserResponse: {
      avatar_url?: string | null;
      display_name?: string | null;
      followed_at: string;
      id: string;
      is_persona: boolean;
      level: number;
      persona_kind: "editorial" | "automation" | "fictional" | null;
      post_count: number;
      role: string;
      topic_count: number;
      trust_level: number;
      trust_level_label: string;
      username: string;
    };
    UserStatusResponse: {
      status: string;
      user_id: string;
      username: string;
    };
    UserStatusUpdateRequest: {
      note?: string | null;
      status: "active" | "silenced" | "suspended";
    };
    ValidationError: {
      ctx?: Record<string, unknown>;
      input?: unknown;
      loc: Array<string | number>;
      msg: string;
      type: string;
    };
    VerifyEmailRequest: {
      code: string;
      email: string;
    };
    VoteRequest: {
      value?: -1 | 0 | 1;
    };
    VoteStateResponse: {
      count: number;
      score: number;
      target_id: string;
      target_type: "post" | "topic";
      value: number;
    };
    WeatherArea: {
      lat_tenths: number;
      lon_tenths: number;
    };
    WeatherCity: {
      id: number;
      latitude: number;
      longitude: number;
      name: string;
    };
    WebDocument: {
      blocks: Array<components["schemas"]["TextBlock"] | components["schemas"]["WebTable"] | components["schemas"]["WebList"]>;
      content_type?: "webpage";
      source: string;
      title: string;
    };
    WebhookDeliveryResponse: {
      attempt_count: number;
      created_at: string;
      delivered_at?: string | null;
      endpoint_id: string;
      endpoint_name?: string | null;
      event_type: string;
      id: string;
      last_error?: string | null;
      last_status_code?: number | null;
      max_attempts: number;
      next_attempt_at?: string | null;
      response_body_excerpt?: string | null;
      status: "pending" | "retrying" | "succeeded" | "failed" | "disabled" | string;
      updated_at: string;
    };
    WebhookEndpointCreateRequest: {
      events?: Array<string>;
      name: string;
      note?: string | null;
      url: string;
    };
    WebhookEndpointCreateResponse: {
      secret: string;
      webhook: components["schemas"]["WebhookEndpointResponse"];
    };
    WebhookEndpointResponse: {
      active: boolean;
      created_at: string;
      created_by_id?: string | null;
      disabled_at?: string | null;
      disabled_by_id?: string | null;
      events: Array<string>;
      id: string;
      name: string;
      note?: string | null;
      updated_at: string;
      url: string;
    };
    WebList: {
      items: Array<string>;
      type?: "list";
    };
    WebTable: {
      header_rows: number;
      merged: boolean;
      rows: Array<Array<string>>;
      type?: "table";
    };
    WishItemPublic: {
      can_remove?: boolean;
      created_on: string;
      has_photo?: boolean;
      id: string;
      kind: "star" | "card" | "letter" | "photo";
      opens_on?: string | null;
      ornament?: "star" | "bell" | "ball" | null;
      place: Array<unknown>;
      received_light?: boolean;
      sealed?: boolean;
      sent_light?: boolean;
      target_id?: string | null;
      text?: string | null;
    };
    WishTreeCreate: {
      title: string;
    };
    WishTreeMine: {
      share_id: string;
      title: string;
    };
    WishTreeParticipation: {
      accepting: boolean;
    };
    WishTreePublic: {
      accepting: boolean;
      can_manage: boolean;
      items: Array<components["schemas"]["WishItemPublic"]>;
      title: string;
    };
    WordsTemplate: {
      kind: "words";
      reverse: boolean;
      roundSize: number;
      seconds: number;
      shuffle: boolean;
      version: number;
    };
    WorkflowCapabilities: {
      assistant_enabled: boolean;
      enabled: boolean;
      sources: Array<components["schemas"]["WorkflowSource"]>;
    };
    WorkflowDefinition: {
      daily_at?: string | null;
      edges: Array<components["schemas"]["WorkflowEdge"]>;
      name: string;
      nodes: Array<components["schemas"]["WorkflowNode"]>;
      origin_ids?: Array<string>;
      source: "games" | "game_origins" | "covers" | "toolbox" | "hot_lists" | "project_versions" | "project_licenses" | "sites" | "community" | "selection";
    };
    WorkflowDetail: {
      revision: components["schemas"]["WorkflowRevisionInfo"];
      workflow: components["schemas"]["WorkflowInfo"];
    };
    WorkflowEdge: {
      end: string;
      start: string;
    };
    WorkflowEdit: {
      definition: components["schemas"]["WorkflowDefinition"];
      expected_version: number;
    };
    WorkflowInfo: {
      current_version: number;
      daily_at: string | null;
      enabled: boolean;
      id: string;
      last_job_id: string | null;
      lock_version: number;
      name: string;
      next_run_at: string | null;
      source: "games" | "game_origins" | "covers" | "toolbox" | "hot_lists" | "project_versions" | "project_licenses" | "sites" | "community" | "selection";
      updated_at: string;
    };
    WorkflowLaunch: {
      expected_version: number;
      request_id: string;
      selection?: Array<components["schemas"]["SelectionEntry"]>;
    };
    WorkflowLaunchResult: {
      job_id: string;
      reused: boolean;
      version: number;
    };
    WorkflowNode: {
      field?: "title" | "url" | "category" | "state" | "version" | "key" | "http_status" | "spdx" | null;
      id: string;
      kind: "source" | "filter" | "distinct" | "order" | "limit" | "changes" | "review";
      limit?: number | null;
      operation?: "contains" | "excludes" | "equals" | "ascending" | "descending" | null;
      text?: string | null;
    };
    WorkflowPage: {
      items: Array<components["schemas"]["WorkflowInfo"]>;
      next_before: string | null;
    };
    WorkflowPreview: {
      candidate_count: number;
      sample: Array<components["schemas"]["CandidatePreview"]>;
      source_count: number;
      steps: Array<components["schemas"]["WorkflowStep"]>;
    };
    WorkflowRestore: {
      expected_version: number;
      revision: number;
    };
    WorkflowRevisionInfo: {
      created_at: string;
      created_by_id: string | null;
      definition: components["schemas"]["WorkflowDefinition"];
      version: number;
    };
    WorkflowRevisionPage: {
      items: Array<components["schemas"]["WorkflowRevisionInfo"]>;
      next_before: number | null;
    };
    WorkflowSource: {
      available: boolean;
      code: "games" | "game_origins" | "covers" | "toolbox" | "hot_lists" | "project_versions" | "project_licenses" | "sites" | "community" | "selection";
      mode: "database" | "network" | "cache" | "local";
      reason?: string | null;
    };
    WorkflowStep: {
      count_in: number;
      count_out: number;
      kind: "source" | "filter" | "distinct" | "order" | "limit" | "changes" | "review";
      node_id: string;
    };
    WorkflowSwitch: {
      enabled: boolean;
      expected_version: number;
    };
    WorkflowTrial: {
      definition: components["schemas"]["WorkflowDefinition"];
      selection?: Array<components["schemas"]["SelectionEntry"]>;
      workflow_id?: string | null;
    };
    WorkspaceConfigSnapshot: {
      config: {
      [key: string]: unknown;
    } | null;
      revision: string;
      schema_version: number;
      updated_at: string | null;
    };
    WritingExcerpt: {
      board: string;
      paragraph: string;
    };
    WritingRequest: {
      confirmed: boolean;
      model: string;
      request_id: string;
      revision: string;
      selection: components["schemas"]["WritingExcerpt"];
    };
    WritingResult: {
      advice: string;
      quote: string;
      revision: string;
    };
  };
}

export interface paths {
    "/api/v1/admin/analytics/overview": {
      get: { response: components["schemas"]["ApiResponse_AdminAnalyticsReport_"]; operationId: "admin_analytics_overview_api_v1_admin_analytics_overview_get" };
    };
    "/api/v1/admin/api-keys": {
      get: { response: components["schemas"]["ApiResponse_list_ApiKeyResponse__"]; operationId: "list_api_keys_api_v1_admin_api_keys_get" };
      post: { response: components["schemas"]["ApiResponse_ApiKeyCreateResponse_"]; operationId: "create_api_key_api_v1_admin_api_keys_post" };
    };
    "/api/v1/admin/api-keys/{key_id}/disable": {
      post: { response: components["schemas"]["ApiResponse_ApiKeyResponse_"]; operationId: "disable_api_key_api_v1_admin_api_keys__key_id__disable_post" };
    };
    "/api/v1/admin/audit-logs": {
      get: { response: components["schemas"]["ApiResponse_list_AuditLogResponse__"]; operationId: "list_audit_logs_api_v1_admin_audit_logs_get" };
    };
    "/api/v1/admin/automation/assistant": {
      post: { response: components["schemas"]["ApiResponse_AutomationAssistantOutput_"]; operationId: "assistant_api_v1_admin_automation_assistant_post" };
    };
    "/api/v1/admin/automation/assistant/model": {
      get: { response: components["schemas"]["ApiResponse_str_"]; operationId: "assistant_model_api_v1_admin_automation_assistant_model_get" };
    };
    "/api/v1/admin/automation/candidates": {
      get: { response: components["schemas"]["ApiResponse_CandidatePage_"]; operationId: "list_candidates_api_v1_admin_automation_candidates_get" };
    };
    "/api/v1/admin/automation/candidates/{candidate_id}": {
      put: { response: components["schemas"]["ApiResponse_CandidateItem_"]; operationId: "review_candidate_api_v1_admin_automation_candidates__candidate_id__put" };
    };
    "/api/v1/admin/automation/preview": {
      post: { response: components["schemas"]["ApiResponse_WorkflowPreview_"]; operationId: "preview_workflow_api_v1_admin_automation_preview_post" };
    };
    "/api/v1/admin/automation/runs": {
      get: { response: components["schemas"]["ApiResponse_RunPage_"]; operationId: "list_automation_runs_api_v1_admin_automation_runs_get" };
    };
    "/api/v1/admin/automation/runs/{run_id}": {
      get: { response: components["schemas"]["ApiResponse_RunDetail_"]; operationId: "get_automation_run_api_v1_admin_automation_runs__run_id__get" };
    };
    "/api/v1/admin/automation/runs/{run_id}/retry": {
      post: { response: unknown; operationId: "retry_workflow_api_v1_admin_automation_runs__run_id__retry_post" };
    };
    "/api/v1/admin/automation/sources": {
      get: { response: components["schemas"]["ApiResponse_WorkflowCapabilities_"]; operationId: "list_sources_api_v1_admin_automation_sources_get" };
    };
    "/api/v1/admin/automation/tasks": {
      get: { response: components["schemas"]["ApiResponse_Board_"]; operationId: "task_overview_api_v1_admin_automation_tasks_get" };
    };
    "/api/v1/admin/automation/tasks/{key}/slots": {
      put: { response: components["schemas"]["ApiResponse_int_"]; operationId: "change_channel_api_v1_admin_automation_tasks__key__slots_put" };
    };
    "/api/v1/admin/automation/tasks/{key}/tickets": {
      get: { response: components["schemas"]["ApiResponse_list_Ticket__"]; operationId: "task_history_api_v1_admin_automation_tasks__key__tickets_get" };
      post: { response: components["schemas"]["ApiResponse_Ticket_"]; operationId: "request_operation_api_v1_admin_automation_tasks__key__tickets_post" };
    };
    "/api/v1/admin/automation/tickets/{ident}": {
      put: { response: components["schemas"]["ApiResponse_Ticket_"]; operationId: "review_operation_api_v1_admin_automation_tickets__ident__put" };
    };
    "/api/v1/admin/automation/workflows": {
      get: { response: components["schemas"]["ApiResponse_WorkflowPage_"]; operationId: "list_workflows_api_v1_admin_automation_workflows_get" };
      post: { response: components["schemas"]["ApiResponse_WorkflowDetail_"]; operationId: "add_workflow_api_v1_admin_automation_workflows_post" };
    };
    "/api/v1/admin/automation/workflows/{workflow_id}": {
      get: { response: components["schemas"]["ApiResponse_WorkflowDetail_"]; operationId: "workflow_detail_api_v1_admin_automation_workflows__workflow_id__get" };
      put: { response: components["schemas"]["ApiResponse_WorkflowDetail_"]; operationId: "edit_workflow_api_v1_admin_automation_workflows__workflow_id__put" };
    };
    "/api/v1/admin/automation/workflows/{workflow_id}/launch": {
      post: { response: unknown; operationId: "launch_workflow_api_v1_admin_automation_workflows__workflow_id__launch_post" };
    };
    "/api/v1/admin/automation/workflows/{workflow_id}/restore": {
      post: { response: components["schemas"]["ApiResponse_WorkflowDetail_"]; operationId: "restore_workflow_api_v1_admin_automation_workflows__workflow_id__restore_post" };
    };
    "/api/v1/admin/automation/workflows/{workflow_id}/revisions": {
      get: { response: components["schemas"]["ApiResponse_WorkflowRevisionPage_"]; operationId: "version_history_api_v1_admin_automation_workflows__workflow_id__revisions_get" };
    };
    "/api/v1/admin/automation/workflows/{workflow_id}/schedule": {
      put: { response: components["schemas"]["ApiResponse_WorkflowInfo_"]; operationId: "change_schedule_api_v1_admin_automation_workflows__workflow_id__schedule_put" };
    };
    "/api/v1/admin/background-jobs": {
      get: { response: components["schemas"]["ApiResponse_list_AdminBackgroundJobResponse__"]; operationId: "list_background_jobs_api_v1_admin_background_jobs_get" };
    };
    "/api/v1/admin/background-jobs/{job_id}/logs": {
      get: { response: components["schemas"]["ApiResponse_list_AdminBackgroundJobLogResponse__"]; operationId: "list_background_job_logs_api_v1_admin_background_jobs__job_id__logs_get" };
    };
    "/api/v1/admin/backups": {
      get: { response: components["schemas"]["ApiResponse_list_BackupArtifactResponse__"]; operationId: "list_backups_api_v1_admin_backups_get" };
      post: { response: components["schemas"]["ApiResponse_BackupArtifactResponse_"]; operationId: "create_backup_api_v1_admin_backups_post" };
    };
    "/api/v1/admin/backups/{backup_id}": {
      delete: { response: components["schemas"]["ApiResponse_BackupArtifactResponse_"]; operationId: "delete_backup_api_v1_admin_backups__backup_id__delete" };
      get: { response: components["schemas"]["ApiResponse_BackupArtifactResponse_"]; operationId: "get_backup_api_v1_admin_backups__backup_id__get" };
    };
    "/api/v1/admin/backups/{backup_id}/download": {
      get: { response: unknown; operationId: "download_backup_api_v1_admin_backups__backup_id__download_get" };
    };
    "/api/v1/admin/backups/{backup_id}/restore": {
      post: { response: components["schemas"]["ApiResponse_BackupRestoreResponse_"]; operationId: "validate_backup_restore_api_v1_admin_backups__backup_id__restore_post" };
    };
    "/api/v1/admin/badges": {
      get: { response: components["schemas"]["ApiResponse_list_BadgeResponse__"]; operationId: "list_badges_api_v1_admin_badges_get" };
    };
    "/api/v1/admin/catalog": {
      get: { response: components["schemas"]["ApiResponse_AdminCatalogResponse_"]; operationId: "get_admin_catalog_api_v1_admin_catalog_get" };
    };
    "/api/v1/admin/catalog/categories": {
      post: { response: components["schemas"]["ApiResponse_AdminCatalogCategoryResponse_"]; operationId: "create_catalog_category_api_v1_admin_catalog_categories_post" };
    };
    "/api/v1/admin/catalog/categories/{category_id}": {
      put: { response: components["schemas"]["ApiResponse_AdminCatalogCategoryResponse_"]; operationId: "update_catalog_category_api_v1_admin_catalog_categories__category_id__put" };
    };
    "/api/v1/admin/catalog/projects": {
      post: { response: components["schemas"]["ApiResponse_AdminCatalogProjectResponse_"]; operationId: "create_catalog_project_api_v1_admin_catalog_projects_post" };
    };
    "/api/v1/admin/catalog/projects/{project_id}": {
      put: { response: components["schemas"]["ApiResponse_AdminCatalogProjectResponse_"]; operationId: "update_catalog_project_api_v1_admin_catalog_projects__project_id__put" };
    };
    "/api/v1/admin/catalog/submissions": {
      get: { response: components["schemas"]["ApiResponse_list_AdminCatalogSubmissionResponse__"]; operationId: "get_pending_catalog_submissions_api_v1_admin_catalog_submissions_get" };
    };
    "/api/v1/admin/catalog/submissions/{submission_id}/cover": {
      get: { response: unknown; operationId: "get_catalog_submission_cover_api_v1_admin_catalog_submissions__submission_id__cover_get" };
    };
    "/api/v1/admin/catalog/submissions/{submission_id}/evidence": {
      get: { response: components["schemas"]["ApiResponse_CatalogReviewEvidence_"]; operationId: "get_catalog_review_evidence_api_v1_admin_catalog_submissions__submission_id__evidence_get" };
    };
    "/api/v1/admin/catalog/submissions/{submission_id}/review": {
      post: { response: components["schemas"]["ApiResponse_AdminCatalogSubmissionResponse_"]; operationId: "review_catalog_submission_api_v1_admin_catalog_submissions__submission_id__review_post" };
    };
    "/api/v1/admin/dongjing": {
      get: { response: components["schemas"]["ApiResponse_DjManage_"]; operationId: "manage_api_v1_admin_dongjing_get" };
    };
    "/api/v1/admin/dongjing/draft": {
      post: { response: components["schemas"]["ApiResponse_str_"]; operationId: "draft_api_v1_admin_dongjing_draft_post" };
    };
    "/api/v1/admin/dongjing/images/{key_id}": {
      get: { response: unknown; operationId: "preview_api_v1_admin_dongjing_images__key_id__get" };
    };
    "/api/v1/admin/dongjing/publish/{item_id}": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "publish_api_v1_admin_dongjing_publish__item_id__post" };
    };
    "/api/v1/admin/dongjing/review/{mail_id}": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "review_api_v1_admin_dongjing_review__mail_id__post" };
    };
    "/api/v1/admin/email-logs": {
      get: { response: components["schemas"]["ApiResponse_list_AdminEmailLogResponse__"]; operationId: "list_email_logs_api_v1_admin_email_logs_get" };
    };
    "/api/v1/admin/exports/site": {
      get: { response: unknown; operationId: "export_site_api_v1_admin_exports_site_get" };
    };
    "/api/v1/admin/external-integrations": {
      get: { response: components["schemas"]["ApiResponse_list_ExternalIntegrationResponse__"]; operationId: "list_external_integrations_api_v1_admin_external_integrations_get" };
    };
    "/api/v1/admin/external-integrations/{provider}": {
      put: { response: components["schemas"]["ApiResponse_ExternalIntegrationResponse_"]; operationId: "update_external_integration_api_v1_admin_external_integrations__provider__put" };
    };
    "/api/v1/admin/external-integrations/events": {
      get: { response: components["schemas"]["ApiResponse_list_ExternalIntegrationEventResponse__"]; operationId: "list_external_integration_events_api_v1_admin_external_integrations_events_get" };
    };
    "/api/v1/admin/external-integrations/events/{event_id}/retry": {
      post: { response: components["schemas"]["ApiResponse_ExternalIntegrationEventResponse_"]; operationId: "retry_external_integration_event_api_v1_admin_external_integrations_events__event_id__retry_post" };
    };
    "/api/v1/admin/fablespace/access-grants": {
      get: { response: components["schemas"]["ApiResponse_list_FableSpaceAdminAccessRow__"]; operationId: "list_fablespace_access_grants_api_v1_admin_fablespace_access_grants_get" };
    };
    "/api/v1/admin/fablespace/access-grants/{user_id}": {
      delete: { response: components["schemas"]["ApiResponse_FableSpaceAdminAccessRow_"]; operationId: "revoke_fablespace_access_api_v1_admin_fablespace_access_grants__user_id__delete" };
      put: { response: components["schemas"]["ApiResponse_FableSpaceAdminAccessRow_"]; operationId: "grant_or_update_fablespace_access_api_v1_admin_fablespace_access_grants__user_id__put" };
    };
    "/api/v1/admin/feedback": {
      get: { response: components["schemas"]["ApiResponse_FeedbackInbox_"]; operationId: "list_feedback_api_v1_admin_feedback_get" };
    };
    "/api/v1/admin/feedback/{item_id}": {
      put: { response: components["schemas"]["ApiResponse_FeedbackItem_"]; operationId: "handle_feedback_api_v1_admin_feedback__item_id__put" };
    };
    "/api/v1/admin/feedback/{item_id}/image": {
      get: { response: unknown; operationId: "read_feedback_image_api_v1_admin_feedback__item_id__image_get" };
    };
    "/api/v1/admin/frontier-news/collect": {
      post: { response: components["schemas"]["ApiResponse_FrontierNewsCollectResponse_"]; operationId: "collect_all_frontier_news_api_v1_admin_frontier_news_collect_post" };
    };
    "/api/v1/admin/frontier-news/items": {
      get: { response: components["schemas"]["ApiResponse_list_FrontierNewsItemResponse__"]; operationId: "list_frontier_news_items_api_v1_admin_frontier_news_items_get" };
    };
    "/api/v1/admin/frontier-news/items/{item_id}/enrich": {
      post: { response: components["schemas"]["ApiResponse_FrontierNewsItemResponse_"]; operationId: "enrich_frontier_news_item_api_v1_admin_frontier_news_items__item_id__enrich_post" };
    };
    "/api/v1/admin/frontier-news/items/{item_id}/queue": {
      post: { response: components["schemas"]["ApiResponse_FrontierNewsItemResponse_"]; operationId: "queue_frontier_news_item_api_v1_admin_frontier_news_items__item_id__queue_post" };
    };
    "/api/v1/admin/frontier-news/sources": {
      get: { response: components["schemas"]["ApiResponse_list_FrontierNewsSourceResponse__"]; operationId: "list_frontier_news_sources_api_v1_admin_frontier_news_sources_get" };
      post: { response: components["schemas"]["ApiResponse_FrontierNewsSourceResponse_"]; operationId: "create_frontier_news_source_api_v1_admin_frontier_news_sources_post" };
    };
    "/api/v1/admin/frontier-news/sources/{source_id}": {
      delete: { response: components["schemas"]["ApiResponse_FrontierNewsSourceResponse_"]; operationId: "delete_frontier_news_source_api_v1_admin_frontier_news_sources__source_id__delete" };
      put: { response: components["schemas"]["ApiResponse_FrontierNewsSourceResponse_"]; operationId: "update_frontier_news_source_api_v1_admin_frontier_news_sources__source_id__put" };
    };
    "/api/v1/admin/frontier-news/sources/{source_id}/collect": {
      post: { response: components["schemas"]["ApiResponse_FrontierNewsCollectResponse_"]; operationId: "collect_frontier_news_source_api_v1_admin_frontier_news_sources__source_id__collect_post" };
    };
    "/api/v1/admin/migrations/export": {
      get: { response: components["schemas"]["ApiResponse_MigrationExportResponse_"]; operationId: "export_migration_json_api_v1_admin_migrations_export_get" };
    };
    "/api/v1/admin/migrations/import/preview": {
      post: { response: components["schemas"]["ApiResponse_MigrationImportResponse_"]; operationId: "preview_migration_import_api_v1_admin_migrations_import_preview_post" };
    };
    "/api/v1/admin/migrations/import/run": {
      post: { response: components["schemas"]["ApiResponse_MigrationImportResponse_"]; operationId: "run_migration_import_api_v1_admin_migrations_import_run_post" };
    };
    "/api/v1/admin/performance": {
      get: { response: components["schemas"]["ApiResponse_PerformanceReport_"]; operationId: "performance_api_v1_admin_performance_get" };
    };
    "/api/v1/admin/plugins": {
      get: { response: components["schemas"]["ApiResponse_list_PluginResponse__"]; operationId: "list_plugins_api_v1_admin_plugins_get" };
    };
    "/api/v1/admin/plugins/{plugin_id}": {
      put: { response: components["schemas"]["ApiResponse_PluginResponse_"]; operationId: "update_plugin_api_v1_admin_plugins__plugin_id__put" };
    };
    "/api/v1/admin/settings": {
      get: { response: components["schemas"]["ApiResponse_list_SiteSettingResponse__"]; operationId: "list_site_settings_api_v1_admin_settings_get" };
    };
    "/api/v1/admin/settings/{key}": {
      put: { response: components["schemas"]["ApiResponse_SiteSettingResponse_"]; operationId: "update_site_setting_api_v1_admin_settings__key__put" };
    };
    "/api/v1/admin/system": {
      get: { response: components["schemas"]["ApiResponse_AdminSystemOverviewResponse_"]; operationId: "system_overview_api_v1_admin_system_get" };
    };
    "/api/v1/admin/users": {
      get: { response: components["schemas"]["ApiResponse_list_AdminUserResponse__"]; operationId: "list_users_api_v1_admin_users_get" };
    };
    "/api/v1/admin/users/{user_id}": {
      delete: { response: components["schemas"]["ApiResponse_PrivacyActionResponse_"]; operationId: "delete_user_account_api_v1_admin_users__user_id__delete" };
      get: { response: components["schemas"]["ApiResponse_AdminUserResponse_"]; operationId: "get_user_api_v1_admin_users__user_id__get" };
      put: { response: components["schemas"]["ApiResponse_AdminUserResponse_"]; operationId: "update_user_api_v1_admin_users__user_id__put" };
    };
    "/api/v1/admin/users/{user_id}/anonymize": {
      post: { response: components["schemas"]["ApiResponse_PrivacyActionResponse_"]; operationId: "anonymize_user_api_v1_admin_users__user_id__anonymize_post" };
    };
    "/api/v1/admin/users/{user_id}/badges": {
      post: { response: components["schemas"]["ApiResponse_AdminUserResponse_"]; operationId: "grant_user_badge_api_v1_admin_users__user_id__badges_post" };
    };
    "/api/v1/admin/users/{user_id}/badges/{badge_slug}/revoke": {
      post: { response: components["schemas"]["ApiResponse_AdminUserResponse_"]; operationId: "revoke_user_badge_api_v1_admin_users__user_id__badges__badge_slug__revoke_post" };
    };
    "/api/v1/admin/webhook-deliveries": {
      get: { response: components["schemas"]["ApiResponse_list_WebhookDeliveryResponse__"]; operationId: "list_webhook_deliveries_api_v1_admin_webhook_deliveries_get" };
    };
    "/api/v1/admin/webhooks": {
      get: { response: components["schemas"]["ApiResponse_list_WebhookEndpointResponse__"]; operationId: "list_webhooks_api_v1_admin_webhooks_get" };
      post: { response: components["schemas"]["ApiResponse_WebhookEndpointCreateResponse_"]; operationId: "create_webhook_api_v1_admin_webhooks_post" };
    };
    "/api/v1/admin/webhooks/{webhook_id}/disable": {
      post: { response: components["schemas"]["ApiResponse_WebhookEndpointResponse_"]; operationId: "disable_webhook_api_v1_admin_webhooks__webhook_id__disable_post" };
    };
    "/api/v1/afei/away": {
      get: { response: components["schemas"]["ApiResponse_AfeiAwaySummary_"]; operationId: "away_api_v1_afei_away_get" };
    };
    "/api/v1/afei/chat": {
      post: { response: components["schemas"]["ApiResponse_AfeiChatReply_"]; operationId: "chat_api_v1_afei_chat_post" };
    };
    "/api/v1/afei/events": {
      get: { response: components["schemas"]["ApiResponse_AfeiPage_"]; operationId: "events_api_v1_afei_events_get" };
    };
    "/api/v1/afei/interactions": {
      post: { response: components["schemas"]["ApiResponse_AfeiResult_"]; operationId: "interact_api_v1_afei_interactions_post" };
    };
    "/api/v1/afei/me": {
      get: { response: components["schemas"]["ApiResponse_AfeiMe_"]; operationId: "me_api_v1_afei_me_get" };
    };
    "/api/v1/afei/me/interactions": {
      get: { response: components["schemas"]["ApiResponse_AfeiPage_"]; operationId: "mine_api_v1_afei_me_interactions_get" };
    };
    "/api/v1/afei/me/memory": {
      delete: { response: components["schemas"]["ApiResponse_AfeiPrivateMemory_"]; operationId: "clear_my_memory_api_v1_afei_me_memory_delete" };
      get: { response: components["schemas"]["ApiResponse_AfeiPrivateMemory_"]; operationId: "my_memory_api_v1_afei_me_memory_get" };
      put: { response: components["schemas"]["ApiResponse_AfeiPrivateMemory_"]; operationId: "update_my_memory_api_v1_afei_me_memory_put" };
    };
    "/api/v1/afei/props/{prop_key}/event": {
      get: { response: components["schemas"]["ApiResponse_AfeiPropEvent_"]; operationId: "prop_event_api_v1_afei_props__prop_key__event_get" };
    };
    "/api/v1/afei/recap": {
      get: { response: components["schemas"]["ApiResponse_AfeiLifeRecap_"]; operationId: "recap_api_v1_afei_recap_get" };
    };
    "/api/v1/afei/world": {
      get: { response: components["schemas"]["ApiResponse_AfeiUpdate_"]; operationId: "world_api_v1_afei_world_get" };
    };
    "/api/v1/ai/moderation-advice": {
      post: { response: components["schemas"]["ApiResponse_ModerationAdviceResponse_"]; operationId: "moderation_ai_advice_api_v1_ai_moderation_advice_post" };
    };
    "/api/v1/ai/similar-topics": {
      post: { response: components["schemas"]["ApiResponse_list_SimilarTopicResponse__"]; operationId: "suggest_similar_topics_api_v1_ai_similar_topics_post" };
    };
    "/api/v1/ai/similar-topics/check": {
      post: { response: components["schemas"]["ApiResponse_dict_str__str__"]; operationId: "check_similar_topics_api_v1_ai_similar_topics_check_post" };
    };
    "/api/v1/ai/similar-topics/compare": {
      post: { response: components["schemas"]["ApiResponse_SimilarResult_"]; operationId: "compare_questions_api_v1_ai_similar_topics_compare_post" };
    };
    "/api/v1/ai/similar-topics/preview": {
      post: { response: components["schemas"]["ApiResponse_SimilarPlan_"]; operationId: "preview_comparison_api_v1_ai_similar_topics_preview_post" };
    };
    "/api/v1/ai/writing/advice": {
      post: { response: components["schemas"]["ApiResponse_WritingResult_"]; operationId: "review_writing_api_v1_ai_writing_advice_post" };
    };
    "/api/v1/ai/writing/preview": {
      post: { response: components["schemas"]["ApiResponse_SimilarPlan_"]; operationId: "preview_writing_api_v1_ai_writing_preview_post" };
    };
    "/api/v1/auth/2fa/disable": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "disable_two_factor_api_v1_auth_2fa_disable_post" };
    };
    "/api/v1/auth/2fa/enable": {
      post: { response: components["schemas"]["ApiResponse_TwoFactorRecoveryCodesResponse_"]; operationId: "enable_two_factor_api_v1_auth_2fa_enable_post" };
    };
    "/api/v1/auth/2fa/recovery-codes": {
      post: { response: components["schemas"]["ApiResponse_TwoFactorRecoveryCodesResponse_"]; operationId: "regenerate_recovery_codes_api_v1_auth_2fa_recovery_codes_post" };
    };
    "/api/v1/auth/2fa/setup": {
      post: { response: components["schemas"]["ApiResponse_TwoFactorSetupResponse_"]; operationId: "setup_two_factor_api_v1_auth_2fa_setup_post" };
    };
    "/api/v1/auth/2fa/verify-login": {
      post: { response: components["schemas"]["ApiResponse_TokenPair_"]; operationId: "verify_two_factor_login_api_v1_auth_2fa_verify_login_post" };
    };
    "/api/v1/auth/chat-sso/approve": {
      post: { response: components["schemas"]["ApiResponse_ChatSsoApproveResponse_"]; operationId: "approve_api_v1_auth_chat_sso_approve_post" };
    };
    "/api/v1/auth/chat-sso/exchange": {
      post: { response: components["schemas"]["ApiResponse_ChatSsoExchangeResponse_"]; operationId: "exchange_api_v1_auth_chat_sso_exchange_post" };
    };
    "/api/v1/auth/chat-sso/revoke": {
      post: { response: components["schemas"]["ApiResponse_ChatSsoStateResponse_"]; operationId: "revoke_api_v1_auth_chat_sso_revoke_post" };
    };
    "/api/v1/auth/chat-sso/session-state": {
      post: { response: components["schemas"]["ApiResponse_ChatSsoStateResponse_"]; operationId: "session_state_api_v1_auth_chat_sso_session_state_post" };
    };
    "/api/v1/auth/chat-sso/unified-logout-ticket": {
      post: { response: components["schemas"]["ApiResponse_UnifiedLogoutTicketResponse_"]; operationId: "unified_logout_ticket_api_v1_auth_chat_sso_unified_logout_ticket_post" };
    };
    "/api/v1/auth/email-change/confirm": {
      post: { response: components["schemas"]["ApiResponse_UserPublic_"]; operationId: "confirm_email_change_api_v1_auth_email_change_confirm_post" };
    };
    "/api/v1/auth/email-change/request": {
      post: { response: components["schemas"]["ApiResponse_EmailChangeStartResponse_"]; operationId: "request_email_change_api_v1_auth_email_change_request_post" };
    };
    "/api/v1/auth/extension-translate/approve": {
      post: { response: components["schemas"]["ApiResponse_ExtApproveResponse_"]; operationId: "approve_api_v1_auth_extension_translate_approve_post" };
    };
    "/api/v1/auth/extension-translate/check": {
      get: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "check_redirect_api_v1_auth_extension_translate_check_get" };
    };
    "/api/v1/auth/extension-translate/exchange": {
      post: { response: components["schemas"]["ApiResponse_ExtTokenResponse_"]; operationId: "exchange_api_v1_auth_extension_translate_exchange_post" };
    };
    "/api/v1/auth/extension-translate/renew": {
      post: { response: components["schemas"]["ApiResponse_ExtTokenResponse_"]; operationId: "renew_api_v1_auth_extension_translate_renew_post" };
    };
    "/api/v1/auth/extension-translate/revoke": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "revoke_api_v1_auth_extension_translate_revoke_post" };
    };
    "/api/v1/auth/fablespace/access": {
      get: { response: components["schemas"]["ApiResponse_FableSpaceAccessStatusResponse_"]; operationId: "get_fablespace_access_api_v1_auth_fablespace_access_get" };
    };
    "/api/v1/auth/fablespace/exchange": {
      post: { response: components["schemas"]["ApiResponse_FableSpaceSsoExchangeResponse_"]; operationId: "exchange_fablespace_ticket_api_v1_auth_fablespace_exchange_post" };
    };
    "/api/v1/auth/fablespace/introspect": {
      post: { response: components["schemas"]["ApiResponse_FableSpaceSsoIntrospectResponse_"]; operationId: "introspect_fablespace_access_api_v1_auth_fablespace_introspect_post" };
    };
    "/api/v1/auth/fablespace/ticket": {
      post: { response: components["schemas"]["ApiResponse_FableSpaceSsoTicketResponse_"]; operationId: "issue_fablespace_ticket_api_v1_auth_fablespace_ticket_post" };
    };
    "/api/v1/auth/login": {
      post: { response: components["schemas"]["ApiResponse_LoginResponse_"]; operationId: "login_api_v1_auth_login_post" };
    };
    "/api/v1/auth/logout": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "logout_api_v1_auth_logout_post" };
    };
    "/api/v1/auth/me": {
      get: { response: components["schemas"]["ApiResponse_UserPublic_"]; operationId: "me_api_v1_auth_me_get" };
    };
    "/api/v1/auth/oauth/providers": {
      get: { response: components["schemas"]["ApiResponse_OAuthProviderResponse_"]; operationId: "oauth_providers_api_v1_auth_oauth_providers_get" };
    };
    "/api/v1/auth/password-reset/confirm": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "confirm_password_reset_api_v1_auth_password_reset_confirm_post" };
    };
    "/api/v1/auth/password-reset/request": {
      post: { response: components["schemas"]["ApiResponse_PasswordResetStartResponse_"]; operationId: "request_password_reset_api_v1_auth_password_reset_request_post" };
    };
    "/api/v1/auth/password/change": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "change_password_api_v1_auth_password_change_post" };
    };
    "/api/v1/auth/phone-reset/complete": {
      post: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "complete_phone_reset_api_v1_auth_phone_reset_complete_post" };
    };
    "/api/v1/auth/phone-reset/send": {
      post: { response: components["schemas"]["ApiResponse_PhoneSignupSendResponse_"]; operationId: "send_phone_reset_api_v1_auth_phone_reset_send_post" };
    };
    "/api/v1/auth/phone-signup": {
      get: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "phone_signup_available_api_v1_auth_phone_signup_get" };
    };
    "/api/v1/auth/phone-signup/complete": {
      post: { response: components["schemas"]["ApiResponse_SignupTokenPair_"]; operationId: "complete_phone_signup_api_v1_auth_phone_signup_complete_post" };
    };
    "/api/v1/auth/phone-signup/send": {
      post: { response: components["schemas"]["ApiResponse_PhoneSignupSendResponse_"]; operationId: "send_phone_signup_api_v1_auth_phone_signup_send_post" };
    };
    "/api/v1/auth/refresh": {
      post: { response: components["schemas"]["ApiResponse_dict_str__str__"]; operationId: "refresh_api_v1_auth_refresh_post" };
    };
    "/api/v1/auth/register": {
      post: { response: components["schemas"]["ApiResponse_RegistrationStartResponse_"]; operationId: "register_api_v1_auth_register_post" };
    };
    "/api/v1/auth/resend-verification": {
      post: { response: components["schemas"]["ApiResponse_RegistrationStartResponse_"]; operationId: "resend_verification_api_v1_auth_resend_verification_post" };
    };
    "/api/v1/auth/sessions": {
      get: { response: components["schemas"]["ApiResponse_list_SessionResponse__"]; operationId: "list_sessions_api_v1_auth_sessions_get" };
    };
    "/api/v1/auth/sessions/{session_id}": {
      delete: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "revoke_session_api_v1_auth_sessions__session_id__delete" };
    };
    "/api/v1/auth/sessions/revoke-others": {
      post: { response: components["schemas"]["ApiResponse_dict_str__int__"]; operationId: "revoke_other_sessions_api_v1_auth_sessions_revoke_others_post" };
    };
    "/api/v1/auth/signup-readiness": {
      get: { response: components["schemas"]["ApiResponse_SignupReadiness_"]; operationId: "signup_readiness_api_v1_auth_signup_readiness_get" };
    };
    "/api/v1/auth/unified/authorize": {
      post: { response: components["schemas"]["ApiResponse_UnifiedAuthorizeResponse_"]; operationId: "authorize_api_v1_auth_unified_authorize_post" };
    };
    "/api/v1/auth/unified/bootstrap": {
      post: { response: components["schemas"]["ApiResponse_UnifiedAccessResponse_"]; operationId: "bootstrap_api_v1_auth_unified_bootstrap_post" };
    };
    "/api/v1/auth/unified/chat-approve": {
      post: { response: components["schemas"]["ApiResponse_ChatSsoApproveResponse_"]; operationId: "chat_approve_api_v1_auth_unified_chat_approve_post" };
    };
    "/api/v1/auth/unified/exchange": {
      post: { response: components["schemas"]["ApiResponse_UnifiedAccessResponse_"]; operationId: "exchange_api_v1_auth_unified_exchange_post" };
    };
    "/api/v1/auth/unified/logout": {
      post: { response: components["schemas"]["ApiResponse_UnifiedLogoutResponse_"]; operationId: "logout_api_v1_auth_unified_logout_post" };
    };
    "/api/v1/auth/unified/logout-ticket": {
      post: { response: components["schemas"]["ApiResponse_UnifiedLogoutTicketResponse_"]; operationId: "logout_ticket_api_v1_auth_unified_logout_ticket_post" };
    };
    "/api/v1/auth/unified/state": {
      get: { response: components["schemas"]["ApiResponse_UnifiedStateResponse_"]; operationId: "state_api_v1_auth_unified_state_get" };
    };
    "/api/v1/auth/verify-email": {
      post: { response: components["schemas"]["ApiResponse_SignupTokenPair_"]; operationId: "verify_email_api_v1_auth_verify_email_post" };
    };
    "/api/v1/boards": {
      get: { response: components["schemas"]["ApiResponse_list_BoardResponse__"]; operationId: "list_boards_api_v1_boards_get" };
      post: { response: components["schemas"]["ApiResponse_BoardResponse_"]; operationId: "create_board_api_v1_boards_post" };
    };
    "/api/v1/boards/{slug}": {
      get: { response: components["schemas"]["ApiResponse_BoardDetailResponse_"]; operationId: "get_board_api_v1_boards__slug__get" };
    };
    "/api/v1/boards/{slug}/follow": {
      delete: { response: components["schemas"]["ApiResponse_BoardFollowResponse_"]; operationId: "unfollow_board_api_v1_boards__slug__follow_delete" };
      put: { response: components["schemas"]["ApiResponse_BoardFollowResponse_"]; operationId: "follow_board_api_v1_boards__slug__follow_put" };
    };
    "/api/v1/boards/{slug}/members/{username}": {
      delete: { response: components["schemas"]["ApiResponse_BoardMemberRemoveResponse_"]; operationId: "remove_board_member_api_v1_boards__slug__members__username__delete" };
      put: { response: components["schemas"]["ApiResponse_BoardMemberResponse_"]; operationId: "update_board_member_api_v1_boards__slug__members__username__put" };
    };
    "/api/v1/boards/{slug}/settings": {
      get: { response: components["schemas"]["ApiResponse_BoardSettingsResponse_"]; operationId: "get_board_settings_api_v1_boards__slug__settings_get" };
      put: { response: components["schemas"]["ApiResponse_BoardResponse_"]; operationId: "update_board_settings_api_v1_boards__slug__settings_put" };
    };
    "/api/v1/boards/{slug}/topics": {
      get: { response: components["schemas"]["ApiResponse_list_TopicResponse__"]; operationId: "list_board_topics_api_v1_boards__slug__topics_get" };
      post: { response: components["schemas"]["ApiResponse_TopicResponse_"]; operationId: "create_topic_api_v1_boards__slug__topics_post" };
    };
    "/api/v1/catalog": {
      get: { response: components["schemas"]["ApiResponse_CatalogResponse_"]; operationId: "get_catalog_api_v1_catalog_get" };
    };
    "/api/v1/catalog/categories/{slug}/projects": {
      get: { response: components["schemas"]["ApiResponse_CatalogCategoryProjectsResponse_"]; operationId: "get_catalog_category_projects_api_v1_catalog_categories__slug__projects_get" };
    };
    "/api/v1/catalog/overview": {
      get: { response: components["schemas"]["ApiResponse_CatalogOverviewResponse_"]; operationId: "get_catalog_overview_api_v1_catalog_overview_get" };
    };
    "/api/v1/catalog/projects/{project_id}/ratings": {
      post: { response: components["schemas"]["ApiResponse_CatalogRatingStateResponse_"]; operationId: "rate_catalog_project_api_v1_catalog_projects__project_id__ratings_post" };
    };
    "/api/v1/catalog/projects/{project_id}/views": {
      post: { response: components["schemas"]["ApiResponse_CatalogViewStateResponse_"]; operationId: "record_catalog_project_view_api_v1_catalog_projects__project_id__views_post" };
    };
    "/api/v1/catalog/submissions": {
      post: { response: components["schemas"]["ApiResponse_CatalogSubmissionCreateResponse_"]; operationId: "submit_catalog_project_api_v1_catalog_submissions_post" };
    };
    "/api/v1/daily-reports": {
      get: { response: components["schemas"]["ApiResponse_list_DailyReportResponse__"]; operationId: "list_daily_reports_api_v1_daily_reports_get" };
    };
    "/api/v1/daily-reports/{report_id}": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "delete_daily_report_api_v1_daily_reports__report_id__delete" };
    };
    "/api/v1/daily-reports/history": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "clear_daily_report_history_api_v1_daily_reports_history_delete" };
    };
    "/api/v1/daily-reports/profile": {
      get: { response: components["schemas"]["ApiResponse_DailyReportProfileResponse_"]; operationId: "get_daily_report_profile_api_v1_daily_reports_profile_get" };
      put: { response: components["schemas"]["ApiResponse_DailyReportProfileResponse_"]; operationId: "update_daily_report_profile_api_v1_daily_reports_profile_put" };
    };
    "/api/v1/daily-reports/profile/preferences": {
      post: { response: components["schemas"]["ApiResponse_DailyReportProfileResponse_"]; operationId: "accept_daily_report_preference_api_v1_daily_reports_profile_preferences_post" };
    };
    "/api/v1/daily-reports/profile/reset": {
      post: { response: components["schemas"]["ApiResponse_DailyReportProfileResponse_"]; operationId: "reset_daily_report_profile_api_v1_daily_reports_profile_reset_post" };
    };
    "/api/v1/daily-reports/sessions": {
      post: { response: components["schemas"]["ApiResponse_DailyReportSessionResponse_"]; operationId: "start_daily_report_session_api_v1_daily_reports_sessions_post" };
    };
    "/api/v1/daily-reports/sessions/{session_id}": {
      get: { response: components["schemas"]["ApiResponse_DailyReportSessionResponse_"]; operationId: "get_daily_report_session_api_v1_daily_reports_sessions__session_id__get" };
    };
    "/api/v1/daily-reports/sessions/{session_id}/confirm": {
      post: { response: components["schemas"]["ApiResponse_DailyReportResponse_"]; operationId: "confirm_daily_report_session_api_v1_daily_reports_sessions__session_id__confirm_post" };
    };
    "/api/v1/daily-reports/sessions/{session_id}/messages": {
      post: { response: components["schemas"]["ApiResponse_DailyReportSessionResponse_"]; operationId: "continue_daily_report_session_api_v1_daily_reports_sessions__session_id__messages_post" };
    };
    "/api/v1/docs/public": {
      get: { response: components["schemas"]["ApiResponse_PublicApiDocsResponse_"]; operationId: "public_api_docs_api_v1_docs_public_get" };
    };
    "/api/v1/dongjing": {
      get: { response: components["schemas"]["ApiResponse_DjFeed_"]; operationId: "feed_api_v1_dongjing_get" };
    };
    "/api/v1/dongjing/badge": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "choose_api_v1_dongjing_badge_post" };
    };
    "/api/v1/dongjing/claim": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "claim_api_v1_dongjing_claim_post" };
    };
    "/api/v1/dongjing/favorites": {
      get: { response: components["schemas"]["ApiResponse_list_DjLink__"]; operationId: "favorites_api_v1_dongjing_favorites_get" };
    };
    "/api/v1/dongjing/items/{item_id}/image": {
      get: { response: unknown; operationId: "image_api_v1_dongjing_items__item_id__image_get" };
    };
    "/api/v1/dongjing/mine": {
      get: { response: components["schemas"]["ApiResponse_list_DjMail__"]; operationId: "mine_api_v1_dongjing_mine_get" };
    };
    "/api/v1/dongjing/react": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "react_api_v1_dongjing_react_post" };
    };
    "/api/v1/dongjing/report": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "report_api_v1_dongjing_report_post" };
    };
    "/api/v1/dongjing/submit": {
      post: { response: components["schemas"]["ApiResponse_str_"]; operationId: "submit_api_v1_dongjing_submit_post" };
    };
    "/api/v1/dongjing/withdraw/{mail_id}": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "withdraw_api_v1_dongjing_withdraw__mail_id__post" };
    };
    "/api/v1/drafts": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "delete_draft_api_v1_drafts_delete" };
      get: { response: components["schemas"]["ApiResponse_list_DraftResponse__"]; operationId: "list_drafts_api_v1_drafts_get" };
      put: { response: components["schemas"]["ApiResponse_DraftResponse_"]; operationId: "save_draft_api_v1_drafts_put" };
    };
    "/api/v1/drafts/lookup": {
      get: { response: components["schemas"]["ApiResponse_Union_DraftResponse__NoneType__"]; operationId: "lookup_draft_api_v1_drafts_lookup_get" };
    };
    "/api/v1/email/preferences": {
      get: { response: components["schemas"]["ApiResponse_EmailPreferenceResponse_"]; operationId: "get_email_preferences_api_v1_email_preferences_get" };
      put: { response: components["schemas"]["ApiResponse_EmailPreferenceResponse_"]; operationId: "update_email_preferences_api_v1_email_preferences_put" };
    };
    "/api/v1/email/webhooks/delivery": {
      post: { response: components["schemas"]["ApiResponse_EmailDeliveryEventResponse_"]; operationId: "record_delivery_webhook_api_v1_email_webhooks_delivery_post" };
    };
    "/api/v1/email/webhooks/inbound-reply": {
      post: { response: components["schemas"]["ApiResponse_InboundEmailResponse_"]; operationId: "record_inbound_reply_webhook_api_v1_email_webhooks_inbound_reply_post" };
    };
    "/api/v1/events": {
      get: { response: components["schemas"]["ApiResponse_list_EventResponse__"]; operationId: "list_events_api_v1_events_get" };
      post: { response: components["schemas"]["ApiResponse_EventResponse_"]; operationId: "create_event_api_v1_events_post" };
    };
    "/api/v1/events/{event_id}": {
      delete: { response: components["schemas"]["ApiResponse_EventResponse_"]; operationId: "delete_event_api_v1_events__event_id__delete" };
    };
    "/api/v1/events/{event_id}/lifecycle": {
      put: { response: components["schemas"]["ApiResponse_EventResponse_"]; operationId: "update_event_lifecycle_api_v1_events__event_id__lifecycle_put" };
    };
    "/api/v1/events/{event_id}/rsvp": {
      put: { response: components["schemas"]["ApiResponse_EventRsvpResponse_"]; operationId: "rsvp_event_api_v1_events__event_id__rsvp_put" };
    };
    "/api/v1/events/calendar.ics": {
      get: { response: unknown; operationId: "calendar_ics_api_v1_events_calendar_ics_get" };
    };
    "/api/v1/feedback": {
      post: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "send_feedback_api_v1_feedback_post" };
    };
    "/api/v1/healthz": {
      get: { response: components["schemas"]["ApiResponse_dict_str__str__"]; operationId: "healthz_api_v1_healthz_get" };
    };
    "/api/v1/integrations/{provider}/webhook": {
      post: { response: components["schemas"]["ApiResponse_ExternalWebhookResponse_"]; operationId: "external_provider_webhook_api_v1_integrations__provider__webhook_post" };
    };
    "/api/v1/integrations/github/issue": {
      get: { response: components["schemas"]["ApiResponse_GitHubIssuePreviewResponse_"]; operationId: "github_issue_preview_api_v1_integrations_github_issue_get" };
    };
    "/api/v1/integrations/me": {
      get: { response: components["schemas"]["ApiResponse_ApiKeyResponse_"]; operationId: "api_key_me_api_v1_integrations_me_get" };
    };
    "/api/v1/invites": {
      get: { response: components["schemas"]["ApiResponse_MyBoardInvitesResponse_"]; operationId: "list_my_invites_api_v1_invites_get" };
      post: { response: components["schemas"]["ApiResponse_BoardInviteResponse_"]; operationId: "create_invite_api_v1_invites_post" };
    };
    "/api/v1/invites/{invite_id}/accept": {
      put: { response: components["schemas"]["ApiResponse_BoardInviteResponse_"]; operationId: "accept_invite_api_v1_invites__invite_id__accept_put" };
    };
    "/api/v1/invites/{invite_id}/decline": {
      put: { response: components["schemas"]["ApiResponse_BoardInviteResponse_"]; operationId: "decline_invite_api_v1_invites__invite_id__decline_put" };
    };
    "/api/v1/invites/{invite_id}/revoke": {
      put: { response: components["schemas"]["ApiResponse_BoardInviteResponse_"]; operationId: "revoke_invite_api_v1_invites__invite_id__revoke_put" };
    };
    "/api/v1/moderation/audit-logs": {
      get: { response: components["schemas"]["ApiResponse_list_AuditLogResponse__"]; operationId: "list_audit_logs_api_v1_moderation_audit_logs_get" };
    };
    "/api/v1/moderation/flags": {
      post: { response: components["schemas"]["ApiResponse_FlagResponse_"]; operationId: "create_flag_api_v1_moderation_flags_post" };
    };
    "/api/v1/moderation/flags/{flag_id}/status": {
      put: { response: components["schemas"]["ApiResponse_FlagResponse_"]; operationId: "update_flag_status_api_v1_moderation_flags__flag_id__status_put" };
    };
    "/api/v1/moderation/posts/{post_id}/delete": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "delete_post_api_v1_moderation_posts__post_id__delete_put" };
    };
    "/api/v1/moderation/posts/{post_id}/hide": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "hide_post_api_v1_moderation_posts__post_id__hide_put" };
    };
    "/api/v1/moderation/posts/{post_id}/restore": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "restore_post_api_v1_moderation_posts__post_id__restore_put" };
    };
    "/api/v1/moderation/queue": {
      get: { response: components["schemas"]["ApiResponse_list_FlagResponse__"]; operationId: "list_moderation_queue_api_v1_moderation_queue_get" };
    };
    "/api/v1/moderation/reviewables": {
      get: { response: components["schemas"]["ApiResponse_list_ReviewableResponse__"]; operationId: "list_reviewables_api_v1_moderation_reviewables_get" };
    };
    "/api/v1/moderation/reviewables/{reviewable_id}/appeal": {
      post: { response: components["schemas"]["ApiResponse_ReviewableResponse_"]; operationId: "appeal_reviewable_api_v1_moderation_reviewables__reviewable_id__appeal_post" };
    };
    "/api/v1/moderation/reviewables/{reviewable_id}/claim": {
      post: { response: components["schemas"]["ApiResponse_ReviewableResponse_"]; operationId: "claim_reviewable_api_v1_moderation_reviewables__reviewable_id__claim_post" };
    };
    "/api/v1/moderation/reviewables/{reviewable_id}/decide": {
      post: { response: components["schemas"]["ApiResponse_ReviewableResponse_"]; operationId: "decide_reviewable_api_v1_moderation_reviewables__reviewable_id__decide_post" };
    };
    "/api/v1/moderation/reviewables/{reviewable_id}/release": {
      post: { response: components["schemas"]["ApiResponse_ReviewableResponse_"]; operationId: "release_reviewable_api_v1_moderation_reviewables__reviewable_id__release_post" };
    };
    "/api/v1/moderation/reviewables/bulk-decide": {
      post: { response: components["schemas"]["ApiResponse_ReviewableBulkDecisionResponse_"]; operationId: "decide_reviewables_bulk_api_v1_moderation_reviewables_bulk_decide_post" };
    };
    "/api/v1/moderation/reviewables/me": {
      get: { response: components["schemas"]["ApiResponse_list_ReviewableResponse__"]; operationId: "list_my_reviewables_api_v1_moderation_reviewables_me_get" };
    };
    "/api/v1/moderation/screened-rules": {
      get: { response: components["schemas"]["ApiResponse_list_ScreenedRuleResponse__"]; operationId: "list_screened_rules_api_v1_moderation_screened_rules_get" };
      post: { response: components["schemas"]["ApiResponse_ScreenedRuleResponse_"]; operationId: "create_screened_rule_api_v1_moderation_screened_rules_post" };
    };
    "/api/v1/moderation/screened-rules/{rule_id}": {
      delete: { response: components["schemas"]["ApiResponse_dict_str__bool__"]; operationId: "delete_screened_rule_api_v1_moderation_screened_rules__rule_id__delete" };
    };
    "/api/v1/moderation/spam-actions": {
      get: { response: components["schemas"]["ApiResponse_list_SpamActionResponse__"]; operationId: "list_spam_actions_api_v1_moderation_spam_actions_get" };
    };
    "/api/v1/moderation/topics/{topic_id}/delete": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "delete_topic_api_v1_moderation_topics__topic_id__delete_put" };
    };
    "/api/v1/moderation/topics/{topic_id}/hide": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "hide_topic_api_v1_moderation_topics__topic_id__hide_put" };
    };
    "/api/v1/moderation/topics/{topic_id}/restore": {
      put: { response: components["schemas"]["ApiResponse_ModerationActionResponse_"]; operationId: "restore_topic_api_v1_moderation_topics__topic_id__restore_put" };
    };
    "/api/v1/moderation/users/{user_id}/status": {
      put: { response: components["schemas"]["ApiResponse_UserStatusResponse_"]; operationId: "update_user_status_api_v1_moderation_users__user_id__status_put" };
    };
    "/api/v1/notifications": {
      get: { response: components["schemas"]["ApiResponse_NotificationListResponse_"]; operationId: "list_notifications_api_v1_notifications_get" };
    };
    "/api/v1/notifications/push-subscription": {
      delete: { response: components["schemas"]["ApiResponse_PushSubscriptionStateResponse_"]; operationId: "delete_push_subscription_api_v1_notifications_push_subscription_delete" };
      get: { response: components["schemas"]["ApiResponse_PushSubscriptionStateResponse_"]; operationId: "get_push_subscription_api_v1_notifications_push_subscription_get" };
      post: { response: components["schemas"]["ApiResponse_PushSubscriptionStateResponse_"]; operationId: "save_push_subscription_api_v1_notifications_push_subscription_post" };
    };
    "/api/v1/notifications/read": {
      put: { response: components["schemas"]["ApiResponse_NotificationReadResponse_"]; operationId: "mark_notifications_read_api_v1_notifications_read_put" };
    };
    "/api/v1/notifications/stream": {
      get: { response: unknown; operationId: "stream_notifications_api_v1_notifications_stream_get" };
    };
    "/api/v1/parallel-life/fantasy/questions": {
      get: { response: components["schemas"]["ApiResponse_list_FantasyQuestion__"]; operationId: "fantasy_questions_api_v1_parallel_life_fantasy_questions_get" };
    };
    "/api/v1/parallel-life/portrait/questions": {
      get: { response: components["schemas"]["ApiResponse_PortraitDeck_"]; operationId: "questions_api_v1_parallel_life_portrait_questions_get" };
    };
    "/api/v1/parallel-life/quote": {
      post: { response: components["schemas"]["ApiResponse_LifeQuote_"]; operationId: "quote_life_api_v1_parallel_life_quote_post" };
    };
    "/api/v1/parallel-life/render": {
      post: { response: components["schemas"]["ApiResponse_LifeResult_"]; operationId: "render_life_api_v1_parallel_life_render_post" };
    };
    "/api/v1/posts/{post_id}": {
      delete: { response: components["schemas"]["ApiResponse_PostResponse_"]; operationId: "delete_post_api_v1_posts__post_id__delete" };
      patch: { response: components["schemas"]["ApiResponse_PostResponse_"]; operationId: "update_post_api_v1_posts__post_id__patch" };
    };
    "/api/v1/posts/{post_id}/like": {
      delete: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "unlike_post_api_v1_posts__post_id__like_delete" };
      put: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "like_post_api_v1_posts__post_id__like_put" };
    };
    "/api/v1/posts/{post_id}/revisions": {
      get: { response: components["schemas"]["ApiResponse_list_PostRevisionResponse__"]; operationId: "list_post_revisions_api_v1_posts__post_id__revisions_get" };
    };
    "/api/v1/posts/{post_id}/revisions/{revision_id}": {
      get: { response: components["schemas"]["ApiResponse_PostRevisionResponse_"]; operationId: "get_post_revision_api_v1_posts__post_id__revisions__revision_id__get" };
    };
    "/api/v1/posts/{post_id}/revisions/{revision_id}/restore": {
      post: { response: components["schemas"]["ApiResponse_PostResponse_"]; operationId: "restore_post_revision_api_v1_posts__post_id__revisions__revision_id__restore_post" };
    };
    "/api/v1/posts/{post_id}/vote": {
      put: { response: components["schemas"]["ApiResponse_VoteStateResponse_"]; operationId: "vote_post_api_v1_posts__post_id__vote_put" };
    };
    "/api/v1/search": {
      get: { response: components["schemas"]["ApiResponse_list_TopicResponse__"]; operationId: "search_topics_api_v1_search_get" };
    };
    "/api/v1/search/ai-answer": {
      post: { response: components["schemas"]["ApiResponse_ForumAnswer_"]; operationId: "answer_question_api_v1_search_ai_answer_post" };
    };
    "/api/v1/search/ai-check": {
      post: { response: components["schemas"]["ApiResponse_str_"]; operationId: "check_sources_api_v1_search_ai_check_post" };
    };
    "/api/v1/search/ai-sources": {
      post: { response: components["schemas"]["ApiResponse_ForumEvidence_"]; operationId: "find_sources_api_v1_search_ai_sources_post" };
    };
    "/api/v1/seo/meta": {
      get: { response: components["schemas"]["ApiResponse_SeoMetaResponse_"]; operationId: "seo_meta_api_v1_seo_meta_get" };
    };
    "/api/v1/site/extensions": {
      get: { response: components["schemas"]["ApiResponse_list_PluginUiExtensionResponse__"]; operationId: "public_site_extensions_api_v1_site_extensions_get" };
    };
    "/api/v1/site/settings": {
      get: { response: components["schemas"]["ApiResponse_PublicSiteSettingsResponse_"]; operationId: "public_site_settings_api_v1_site_settings_get" };
    };
    "/api/v1/space/feed": {
      get: { response: components["schemas"]["ApiResponse_list_SpaceJournalItemResponse__"]; operationId: "list_public_space_feed_api_v1_space_feed_get" };
    };
    "/api/v1/space/journals": {
      post: { response: components["schemas"]["ApiResponse_SpaceJournalItemResponse_"]; operationId: "create_journal_entry_api_v1_space_journals_post" };
    };
    "/api/v1/space/journals/{entry_id}": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "delete_journal_entry_api_v1_space_journals__entry_id__delete" };
      patch: { response: components["schemas"]["ApiResponse_SpaceJournalItemResponse_"]; operationId: "update_journal_entry_api_v1_space_journals__entry_id__patch" };
    };
    "/api/v1/space/journals/{entry_id}/comments": {
      get: { response: components["schemas"]["ApiResponse_SpaceJournalCommentPage_"]; operationId: "list_journal_comments_api_v1_space_journals__entry_id__comments_get" };
      post: { response: components["schemas"]["ApiResponse_SpaceJournalCommentResponse_"]; operationId: "create_journal_comment_api_v1_space_journals__entry_id__comments_post" };
    };
    "/api/v1/space/journals/{entry_id}/comments/{comment_id}": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "delete_journal_comment_api_v1_space_journals__entry_id__comments__comment_id__delete" };
    };
    "/api/v1/space/journals/{entry_id}/like": {
      post: { response: components["schemas"]["ApiResponse_SpaceJournalItemResponse_"]; operationId: "like_journal_entry_api_v1_space_journals__entry_id__like_post" };
    };
    "/api/v1/space/journals/{entry_id}/react": {
      post: { response: components["schemas"]["ApiResponse_SpaceJournalItemResponse_"]; operationId: "react_journal_entry_api_v1_space_journals__entry_id__react_post" };
    };
    "/api/v1/space/ledger": {
      post: { response: components["schemas"]["ApiResponse_SpaceLedgerItemResponse_"]; operationId: "create_ledger_entry_api_v1_space_ledger_post" };
    };
    "/api/v1/space/ledger/{entry_id}": {
      delete: { response: components["schemas"]["ApiResponse_bool_"]; operationId: "delete_ledger_entry_api_v1_space_ledger__entry_id__delete" };
    };
    "/api/v1/space/me": {
      get: { response: components["schemas"]["ApiResponse_SpaceMyWorkspaceResponse_"]; operationId: "get_my_space_workspace_api_v1_space_me_get" };
    };
    "/api/v1/space/settings": {
      put: { response: components["schemas"]["ApiResponse_SpaceSettingResponse_"]; operationId: "update_my_space_settings_api_v1_space_settings_put" };
    };
    "/api/v1/space/users/{identifier}": {
      get: { response: components["schemas"]["ApiResponse_SpacePublicProfileResponse_"]; operationId: "get_public_user_space_api_v1_space_users__identifier__get" };
    };
    "/api/v1/tags": {
      get: { response: components["schemas"]["ApiResponse_list_TagResponse__"]; operationId: "list_tags_api_v1_tags_get" };
    };
    "/api/v1/topics": {
      get: { response: components["schemas"]["ApiResponse_list_TopicResponse__"]; operationId: "list_topics_api_v1_topics_get" };
    };
    "/api/v1/topics/{topic_id}": {
      get: { response: components["schemas"]["ApiResponse_TopicResponse_"]; operationId: "get_topic_api_v1_topics__topic_id__get" };
    };
    "/api/v1/topics/{topic_id}/ai-discussion": {
      get: { response: components["schemas"]["ApiResponse_DiscussionPlan_"]; operationId: "discussion_plan_api_v1_topics__topic_id__ai_discussion_get" };
      post: { response: components["schemas"]["ApiResponse_DiscussionAnswer_"]; operationId: "summarize_discussion_api_v1_topics__topic_id__ai_discussion_post" };
    };
    "/api/v1/topics/{topic_id}/ai-summary": {
      get: { response: components["schemas"]["ApiResponse_TopicAiSummaryResponse_"]; operationId: "get_topic_ai_summary_api_v1_topics__topic_id__ai_summary_get" };
    };
    "/api/v1/topics/{topic_id}/ai-summary/refresh": {
      post: { response: components["schemas"]["ApiResponse_TopicAiSummaryResponse_"]; operationId: "refresh_topic_ai_summary_api_v1_topics__topic_id__ai_summary_refresh_post" };
    };
    "/api/v1/topics/{topic_id}/bookmark": {
      delete: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "unbookmark_topic_api_v1_topics__topic_id__bookmark_delete" };
      put: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "bookmark_topic_api_v1_topics__topic_id__bookmark_put" };
    };
    "/api/v1/topics/{topic_id}/lifecycle": {
      put: { response: components["schemas"]["ApiResponse_TopicResponse_"]; operationId: "update_topic_lifecycle_api_v1_topics__topic_id__lifecycle_put" };
    };
    "/api/v1/topics/{topic_id}/like": {
      delete: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "unlike_topic_api_v1_topics__topic_id__like_delete" };
      put: { response: components["schemas"]["ApiResponse_InteractionStateResponse_"]; operationId: "like_topic_api_v1_topics__topic_id__like_put" };
    };
    "/api/v1/topics/{topic_id}/localizations/{locale}": {
      get: { response: components["schemas"]["ApiResponse_TopicLocalizationResponse_"]; operationId: "get_topic_localization_api_v1_topics__topic_id__localizations__locale__get" };
      put: { response: components["schemas"]["ApiResponse_TopicLocalizationResponse_"]; operationId: "update_topic_localization_api_v1_topics__topic_id__localizations__locale__put" };
    };
    "/api/v1/topics/{topic_id}/merge": {
      post: { response: components["schemas"]["ApiResponse_TopicLifecycleResponse_"]; operationId: "merge_topic_api_v1_topics__topic_id__merge_post" };
    };
    "/api/v1/topics/{topic_id}/move": {
      post: { response: components["schemas"]["ApiResponse_TopicResponse_"]; operationId: "move_topic_api_v1_topics__topic_id__move_post" };
    };
    "/api/v1/topics/{topic_id}/notification-level": {
      get: { response: components["schemas"]["ApiResponse_TopicNotificationLevelResponse_"]; operationId: "get_topic_notification_level_api_v1_topics__topic_id__notification_level_get" };
      put: { response: components["schemas"]["ApiResponse_TopicNotificationLevelResponse_"]; operationId: "set_topic_notification_level_api_v1_topics__topic_id__notification_level_put" };
    };
    "/api/v1/topics/{topic_id}/poll": {
      get: { response: components["schemas"]["ApiResponse_PollResponse_"]; operationId: "get_topic_poll_api_v1_topics__topic_id__poll_get" };
    };
    "/api/v1/topics/{topic_id}/poll/vote": {
      put: { response: components["schemas"]["ApiResponse_PollResponse_"]; operationId: "vote_topic_poll_api_v1_topics__topic_id__poll_vote_put" };
    };
    "/api/v1/topics/{topic_id}/posts": {
      get: { response: components["schemas"]["ApiResponse_list_PostResponse__"]; operationId: "list_posts_api_v1_topics__topic_id__posts_get" };
      post: { response: components["schemas"]["ApiResponse_PostResponse_"]; operationId: "reply_to_topic_api_v1_topics__topic_id__posts_post" };
    };
    "/api/v1/topics/{topic_id}/read-state": {
      put: { response: components["schemas"]["ApiResponse_TopicReadStateResponse_"]; operationId: "mark_topic_read_state_api_v1_topics__topic_id__read_state_put" };
    };
    "/api/v1/topics/{topic_id}/solution": {
      put: { response: components["schemas"]["ApiResponse_TopicResponse_"]; operationId: "set_topic_solution_api_v1_topics__topic_id__solution_put" };
    };
    "/api/v1/topics/{topic_id}/split": {
      post: { response: components["schemas"]["ApiResponse_TopicLifecycleResponse_"]; operationId: "split_topic_api_v1_topics__topic_id__split_post" };
    };
    "/api/v1/topics/{topic_id}/vote": {
      put: { response: components["schemas"]["ApiResponse_VoteStateResponse_"]; operationId: "vote_topic_api_v1_topics__topic_id__vote_put" };
    };
    "/api/v1/topics/immersive-feed": {
      get: { response: components["schemas"]["ApiResponse_list_ImmersiveTopicFeedItemResponse__"]; operationId: "list_immersive_topic_feed_api_v1_topics_immersive_feed_get" };
    };
    "/api/v1/uploads": {
      post: { response: components["schemas"]["ApiResponse_UploadResponse_"]; operationId: "upload_file_api_v1_uploads_post" };
    };
    "/api/v1/uploads/{upload_id}/content": {
      get: { response: unknown; operationId: "get_upload_content_api_v1_uploads__upload_id__content_get" };
    };
    "/api/v1/uploads/{upload_id}/thumbnail": {
      get: { response: unknown; operationId: "get_upload_thumbnail_api_v1_uploads__upload_id__thumbnail_get" };
    };
    "/api/v1/uploads/avatar": {
      post: { response: components["schemas"]["ApiResponse_UserPublic_"]; operationId: "upload_avatar_api_v1_uploads_avatar_post" };
    };
    "/api/v1/users/{username}": {
      get: { response: components["schemas"]["ApiResponse_UserProfileResponse_"]; operationId: "get_user_profile_api_v1_users__username__get" };
    };
    "/api/v1/users/{username}/activity": {
      get: { response: components["schemas"]["ApiResponse_list_UserActivityItemResponse__"]; operationId: "list_user_activity_api_v1_users__username__activity_get" };
    };
    "/api/v1/users/{username}/block": {
      delete: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "unblock_user_api_v1_users__username__block_delete" };
      put: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "block_user_api_v1_users__username__block_put" };
    };
    "/api/v1/users/{username}/follow": {
      delete: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "unfollow_user_api_v1_users__username__follow_delete" };
      put: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "follow_user_api_v1_users__username__follow_put" };
    };
    "/api/v1/users/{username}/ignore": {
      delete: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "unignore_user_api_v1_users__username__ignore_delete" };
      put: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "ignore_user_api_v1_users__username__ignore_put" };
    };
    "/api/v1/users/{username}/relationship": {
      get: { response: components["schemas"]["ApiResponse_UserRelationshipStateResponse_"]; operationId: "get_user_relationship_api_v1_users__username__relationship_get" };
    };
    "/api/v1/users/{username}/relationships/{kind}": {
      get: { response: components["schemas"]["ApiResponse_list_UserRelationshipUserResponse__"]; operationId: "list_user_relationships_api_v1_users__username__relationships__kind__get" };
    };
    "/api/v1/users/{username}/topics": {
      get: { response: components["schemas"]["ApiResponse_list_TopicResponse__"]; operationId: "list_user_topics_api_v1_users__username__topics_get" };
    };
    "/api/v1/users/directory": {
      get: { response: components["schemas"]["ApiResponse_list_UserDirectoryResponse__"]; operationId: "list_user_directory_api_v1_users_directory_get" };
    };
    "/api/v1/users/id/{user_id}": {
      get: { response: components["schemas"]["ApiResponse_UserProfileResponse_"]; operationId: "get_user_profile_by_id_api_v1_users_id__user_id__get" };
    };
    "/api/v1/users/me": {
      delete: { response: components["schemas"]["ApiResponse_PrivacyActionResponse_"]; operationId: "delete_current_user_api_v1_users_me_delete" };
    };
    "/api/v1/users/me/city": {
      get: { response: components["schemas"]["ApiResponse_UserCitySnapshot_"]; operationId: "get_my_city_api_v1_users_me_city_get" };
      put: { response: components["schemas"]["ApiResponse_UserCitySnapshot_"]; operationId: "update_my_city_api_v1_users_me_city_put" };
    };
    "/api/v1/users/me/export": {
      get: { response: unknown; operationId: "export_current_user_api_v1_users_me_export_get" };
    };
    "/api/v1/users/me/profile": {
      patch: { response: components["schemas"]["ApiResponse_UserProfileResponse_"]; operationId: "update_my_profile_api_v1_users_me_profile_patch" };
    };
    "/api/v1/users/messages": {
      get: { response: components["schemas"]["ApiResponse_list_PrivateMessageTopicResponse__"]; operationId: "list_private_messages_api_v1_users_messages_get" };
      post: { response: components["schemas"]["ApiResponse_PrivateMessageTopicResponse_"]; operationId: "create_private_message_api_v1_users_messages_post" };
    };
    "/api/v1/users/privacy/retention": {
      get: { response: components["schemas"]["ApiResponse_RetentionPolicyResponse_"]; operationId: "privacy_retention_policy_api_v1_users_privacy_retention_get" };
    };
    "/api/v1/wish-trees": {
      post: { response: components["schemas"]["ApiResponse_WishTreeMine_"]; operationId: "create_wish_tree_api_v1_wish_trees_post" };
    };
    "/api/v1/wish-trees/guest": {
      post: { response: components["schemas"]["ApiResponse_WishTreeMine_"]; operationId: "create_guest_wish_tree_api_v1_wish_trees_guest_post" };
    };
    "/api/v1/wish-trees/mine": {
      get: { response: components["schemas"]["ApiResponse_Union_WishTreeMine__NoneType__"]; operationId: "read_my_wish_tree_api_v1_wish_trees_mine_get" };
    };
    "/api/v1/wish-trees/shared": {
      get: { response: components["schemas"]["ApiResponse_WishTreePublic_"]; operationId: "read_shared_wish_tree_api_v1_wish_trees_shared_get" };
      patch: { response: components["schemas"]["ApiResponse_WishTreePublic_"]; operationId: "set_wish_tree_participation_api_v1_wish_trees_shared_patch" };
    };
    "/api/v1/wish-trees/shared/items": {
      post: { response: components["schemas"]["ApiResponse_WishItemPublic_"]; operationId: "add_shared_wish_item_api_v1_wish_trees_shared_items_post" };
    };
    "/api/v1/wish-trees/shared/items/{item_id}": {
      delete: { response: components["schemas"]["ApiResponse_dict_str__str__"]; operationId: "remove_wish_item_api_v1_wish_trees_shared_items__item_id__delete" };
    };
    "/api/v1/wish-trees/shared/items/{item_id}/light": {
      put: { response: components["schemas"]["ApiResponse_WishItemPublic_"]; operationId: "light_wish_item_api_v1_wish_trees_shared_items__item_id__light_put" };
    };
    "/api/v1/wish-trees/shared/items/{item_id}/photo": {
      get: { response: unknown; operationId: "read_wish_photo_api_v1_wish_trees_shared_items__item_id__photo_get" };
    };
    "/api/v1/workspace/ai/models": {
      get: { response: components["schemas"]["ModelPolicy"]; operationId: "model_policy_api_v1_workspace_ai_models_get" };
    };
    "/api/v1/workspace/ai/resume-review": {
      post: { response: unknown; operationId: "resume_review_api_v1_workspace_ai_resume_review_post" };
    };
    "/api/v1/workspace/ai/stream": {
      post: { response: unknown; operationId: "stream_answer_api_v1_workspace_ai_stream_post" };
    };
    "/api/v1/workspace/ai/todo-draft": {
      post: { response: components["schemas"]["TodoDraft"]; operationId: "todo_draft_api_v1_workspace_ai_todo_draft_post" };
    };
    "/api/v1/workspace/ai/translate": {
      post: { response: unknown; operationId: "translate_stream_api_v1_workspace_ai_translate_post" };
    };
    "/api/v1/workspace/config": {
      get: { response: components["schemas"]["ApiResponse_WorkspaceConfigSnapshot_"]; operationId: "get_workspace_config_api_v1_workspace_config_get" };
      put: { response: components["schemas"]["ApiResponse_WorkspaceConfigSnapshot_"]; operationId: "put_workspace_config_api_v1_workspace_config_put" };
    };
    "/api/v1/workspace/hot-lists": {
      get: { response: components["schemas"]["ApiResponse_HotListSnapshot_"]; operationId: "get_workspace_hot_lists_api_v1_workspace_hot_lists_get" };
    };
    "/api/v1/workspace/mini-shares/change": {
      post: { response: components["schemas"]["ApiResponse_ManagedShare_"]; operationId: "change_api_v1_workspace_mini_shares_change_post" };
    };
    "/api/v1/workspace/mini-shares/copy": {
      post: { response: components["schemas"]["ApiResponse_SharedTemplate_"]; operationId: "copy_api_v1_workspace_mini_shares_copy_post" };
    };
    "/api/v1/workspace/mini-shares/create": {
      post: { response: components["schemas"]["ApiResponse_ManagedShare_"]; operationId: "create_api_v1_workspace_mini_shares_create_post" };
    };
    "/api/v1/workspace/mini-shares/gallery": {
      get: { response: components["schemas"]["ApiResponse_GalleryPage_"]; operationId: "gallery_api_v1_workspace_mini_shares_gallery_get" };
    };
    "/api/v1/workspace/mini-shares/mine": {
      get: { response: components["schemas"]["ApiResponse_ManagedPage_"]; operationId: "mine_api_v1_workspace_mini_shares_mine_get" };
    };
    "/api/v1/workspace/mini-shares/pending": {
      get: { response: components["schemas"]["ApiResponse_ManagedPage_"]; operationId: "pending_api_v1_workspace_mini_shares_pending_get" };
    };
    "/api/v1/workspace/mini-shares/preview": {
      post: { response: components["schemas"]["ApiResponse_SharedTemplate_"]; operationId: "preview_api_v1_workspace_mini_shares_preview_post" };
    };
    "/api/v1/workspace/research-subscriptions": {
      get: { response: components["schemas"]["ApiResponse_ResearchSubscriptionList_"]; operationId: "get_subscriptions_api_v1_workspace_research_subscriptions_get" };
      post: { response: components["schemas"]["ApiResponse_ResearchSubscriptionList_"]; operationId: "create_subscription_api_v1_workspace_research_subscriptions_post" };
    };
    "/api/v1/workspace/research-subscriptions/{subscription_id}": {
      put: { response: components["schemas"]["ApiResponse_ResearchSubscriptionList_"]; operationId: "edit_subscription_api_v1_workspace_research_subscriptions__subscription_id__put" };
    };
    "/api/v1/workspace/research-subscriptions/{subscription_id}/events": {
      get: { response: components["schemas"]["ApiResponse_ResearchReceiptPage_"]; operationId: "get_subscription_events_api_v1_workspace_research_subscriptions__subscription_id__events_get" };
    };
    "/api/v1/workspace/research-subscriptions/{subscription_id}/state": {
      post: { response: components["schemas"]["ApiResponse_ResearchSubscriptionList_"]; operationId: "change_subscription_api_v1_workspace_research_subscriptions__subscription_id__state_post" };
    };
    "/api/v1/workspace/todos": {
      get: { response: components["schemas"]["ApiResponse_TodoSnapshot_"]; operationId: "get_todos_api_v1_workspace_todos_get" };
      put: { response: components["schemas"]["ApiResponse_TodoSnapshot_"]; operationId: "put_todos_api_v1_workspace_todos_put" };
    };
    "/api/v1/workspace/todos/devices": {
      post: { response: components["schemas"]["ApiResponse_TodoSnapshot_"]; operationId: "set_todo_device_api_v1_workspace_todos_devices_post" };
    };
    "/api/v1/workspace/weather-city": {
      post: { response: components["schemas"]["ApiResponse_Union_WeatherCity__NoneType__"]; operationId: "weather_city_api_v1_workspace_weather_city_post" };
    };
    "/api/v1/workspace/web-materials/read": {
      post: { response: components["schemas"]["ApiResponse_WebDocument_"]; operationId: "read_web_material_api_v1_workspace_web_materials_read_post" };
    };
    "/healthz": {
      get: { response: {
      [key: string]: string;
    }; operationId: "root_healthz_healthz_get" };
    };
    "/metrics": {
      get: { response: unknown; operationId: "metrics_metrics_get" };
    };
    "/p/{topic_id}": {
      get: { response: unknown; operationId: "compact_topic_redirect_p__topic_id__get" };
    };
    "/robots.txt": {
      get: { response: unknown; operationId: "robots_txt_robots_txt_get" };
    };
    "/sitemap.xml": {
      get: { response: unknown; operationId: "sitemap_xml_sitemap_xml_get" };
    };
    "/t/{legacy_slug}/{topic_id}": {
      get: { response: unknown; operationId: "legacy_topic_redirect_t__legacy_slug___topic_id__get" };
    };
}

export type ApiSchema<Name extends keyof components["schemas"]> = components["schemas"][Name];
export type ApiPath<Name extends keyof paths> = paths[Name];
