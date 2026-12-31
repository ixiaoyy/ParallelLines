from app.db.base import Base
from app.db.schema_comments import apply_schema_comments
from app.models.admin import SiteSetting
from app.models.afei import AfeiEvent, AfeiInteraction, AfeiProgress, AfeiWorld
from app.models.ai import AiTopicSummary
from app.models.automation import AutomationCandidate, AutomationRevision, AutomationWorkflow
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.models.backup import BackupArtifact
from app.models.badge import BadgeDefinition, UserBadge, UserTrustLevelEvent
from app.models.catalog import CatalogCategory, CatalogProject, CatalogRating, CatalogSubmission
from app.models.catalog_ai_rating import (
    AiAssessmentDimension,
    AiAssessmentHumanReview,
    AiGameAssessment,
    AiRatingBatch,
    AiRatingRule,
    AiRatingWeightScheme,
)
from app.models.cloud_translate import CloudTranslateDailyUsage
from app.models.daily_report import (
    DailyReport,
    DailyReportMessage,
    DailyReportProfile,
    DailyReportPromptVersion,
    DailyReportSession,
)
from app.models.dongjing import DongjingInbox, DongjingItem, DongjingReaction, DongjingReader
from app.models.draft import Draft
from app.models.email import EmailDeliveryEvent, InboundEmail, UserEmailPreference
from app.models.event import CalendarEvent, EventRsvp
from app.models.feedback import SiteFeedback
from app.models.forum import (
    Board,
    BoardInvitation,
    BoardMember,
    Poll,
    PollOption,
    PollVote,
    Post,
    PostRevision,
    Tag,
    Topic,
    TopicRead,
    TopicView,
    topic_tags,
)
from app.models.integration import (
    ApiKey,
    ExternalIntegration,
    ExternalIntegrationEvent,
    WebhookDelivery,
    WebhookEndpoint,
)
from app.models.interaction import Bookmark, Notification, Reaction, Vote
from app.models.moderation import (
    AuditLog,
    Flag,
    RateLimitEvent,
    Reviewable,
    ReviewableEvent,
    ScreenedRule,
    SpamAction,
)
from app.models.news import FrontierNewsAiRun, FrontierNewsItem, FrontierNewsSource
from app.models.operation import TaskOperation, TaskPolicy
from app.models.product_access import ProductAccessGrant
from app.models.push import PushSubscription
from app.models.search import SearchDocument, SearchLog
from app.models.social import PrivateMessageParticipant, UserRelationship
from app.models.space import SpaceJournalComment, SpaceJournalEntry, SpaceLedgerEntry, SpaceSetting
from app.models.upload import Upload
from app.models.user import (
    EmailVerificationCode,
    User,
    UserPointEvent,
    UserRecoveryCode,
    UserSecurityToken,
    UserSession,
)
from app.models.wish_tree import WishTree, WishTreeItem, WishTreeLight
from app.models.workspace import UserWorkspaceConfig
from app.models.workspace_mini_share import WorkspaceMiniAppShare
from app.models.workspace_research import WorkspaceResearchEvent, WorkspaceResearchSubscription
from app.models.workspace_todo import WorkspaceReminder, WorkspaceTodos

apply_schema_comments(Base.metadata)

__all__ = [
    "WishTree",
    "WishTreeItem",
    "WishTreeLight",
    "AuditLog",
    "AfeiEvent",
    "AfeiInteraction",
    "AfeiProgress",
    "AfeiWorld",
    "DongjingInbox",
    "DongjingItem",
    "DongjingReaction",
    "DongjingReader",
    "AiTopicSummary",
    "AiAssessmentDimension",
    "AiAssessmentHumanReview",
    "AiGameAssessment",
    "AiRatingBatch",
    "AiRatingRule",
    "AiRatingWeightScheme",
    "ApiKey",
    "BadgeDefinition",
    "BackupArtifact",
    "AutomationCandidate",
    "AutomationRevision",
    "AutomationWorkflow",
    "TaskOperation",
    "TaskPolicy",
    "BackgroundJob",
    "BackgroundJobLog",
    "Board",
    "BoardInvitation",
    "BoardMember",
    "Bookmark",
    "CalendarEvent",
    "CatalogCategory",
    "CatalogProject",
    "CatalogRating",
    "CatalogSubmission",
    "CloudTranslateDailyUsage",
    "Draft",
    "DailyReport",
    "DailyReportMessage",
    "DailyReportProfile",
    "DailyReportPromptVersion",
    "DailyReportSession",
    "EmailVerificationCode",
    "EmailDeliveryEvent",
    "EventRsvp",
    "ExternalIntegration",
    "ExternalIntegrationEvent",
    "Flag",
    "FrontierNewsAiRun",
    "FrontierNewsItem",
    "FrontierNewsSource",
    "Notification",
    "InboundEmail",
    "Poll",
    "PollOption",
    "PollVote",
    "Vote",
    "WebhookDelivery",
    "WebhookEndpoint",
    "Post",
    "PostRevision",
    "PrivateMessageParticipant",
    "ProductAccessGrant",
    "PushSubscription",
    "RateLimitEvent",
    "Reviewable",
    "ReviewableEvent",
    "Reaction",
    "ScreenedRule",
    "SearchDocument",
    "SearchLog",
    "SiteSetting",
    "SiteFeedback",
    "SpaceJournalComment",
    "SpaceJournalEntry",
    "SpaceLedgerEntry",
    "SpaceSetting",
    "SpamAction",
    "Tag",
    "Topic",
    "TopicRead",
    "TopicView",
    "Upload",
    "User",
    "UserBadge",
    "UserRelationship",
    "UserPointEvent",
    "UserTrustLevelEvent",
    "UserEmailPreference",
    "UserRecoveryCode",
    "UserSecurityToken",
    "UserSession",
    "UserWorkspaceConfig",
    "WorkspaceMiniAppShare",
    "WorkspaceResearchEvent",
    "WorkspaceResearchSubscription",
    "WorkspaceReminder",
    "WorkspaceTodos",
    "topic_tags",
]
