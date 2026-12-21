export type { PersonaKind } from "@/entities/user/model";
export { default as OperatorIdentityBadge } from "@/features/users/components/OperatorIdentityBadge.vue";
export { builtinTrustLabel } from "@/features/users/model";
export { normalizePersonaKind, operatorIdentity, OPERATOR_IDENTITIES } from "@/features/users/operatorIdentity";
export type { UserBadgeResponse } from "@/features/badges/model";
export { adminRoleLabel, adminStatusLabel } from "@/features/admin/model";
export type { AdminUserResponse, AdminUserUpdateRequest } from "@/features/admin/model";
export {
  useAdminBadges, useAdminUsers, useGrantAdminUserBadge, useRevokeAdminUserBadge, useUpdateAdminUser,
} from "@/features/admin/queries";
export { default as UiAvatar } from "@/shared/ui/Avatar.vue";
