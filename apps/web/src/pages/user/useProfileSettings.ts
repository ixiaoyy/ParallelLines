import { computed, reactive, ref, watch, type ComputedRef } from "vue";

import { useChangePassword, useConfirmEmailChange, useRequestEmailChange } from "@/features/auth/queries";
import type { UserPublic } from "@/features/auth/model";
import type { UserProfile, UserProfileUpdateRequest } from "@/features/users/model";
import { useUpdateMyProfile } from "@/features/users/queries";
import { ApiError } from "@/shared/api/client";
import { currentLocale, setLocale } from "@/shared/i18n/locale";
import { setInterfaceTheme, type InterfaceTheme } from "@/shared/theme/interfaceTheme";

/** 资料与安全表单跟随当前账号，切换内容标签时保留输入，保存后刷新原资料查询。 */
export function useProfileSettings(
  profile: ComputedRef<UserProfile | null>,
  username: ComputedRef<string>,
  currentUser: ComputedRef<UserPublic | null | undefined>,
  refreshProfile: () => Promise<unknown>,
) {
  const profileStatus = ref("");
  const passwordStatus = ref("");
  const passwordError = ref("");
  const emailStatus = ref("");
  const emailStatusAddress = ref("");
  const emailError = ref("");
  const currentPassword = ref("");
  const newPassword = ref("");
  const confirmNewPassword = ref("");
  const newEmail = ref("");
  const emailPassword = ref("");
  const emailToken = ref("");
  const profileDraft = reactive({
    display_name: "",
    bio: "",
    website_url: "",
    location: "",
    profile_visibility: "public" as "public" | "members" | "private",
    show_activity: true,
    interface_theme: "system" as "system" | "light" | "colorful",
    locale: currentLocale.value,
  });
  const updateProfileMutation = useUpdateMyProfile(username);
  const changePasswordMutation = useChangePassword();
  const requestEmailChangeMutation = useRequestEmailChange();
  const confirmEmailChangeMutation = useConfirmEmailChange();
  const accountSettingsBusy = computed(
    () =>
      changePasswordMutation.isPending.value ||
      requestEmailChangeMutation.isPending.value ||
      confirmEmailChangeMutation.isPending.value,
  );

  watch(
    [profile, currentUser],
    ([value, currentUser]) => {
      if (!value) {
        return;
      }
      profileDraft.display_name = value.display_name ?? "";
      profileDraft.bio = value.bio ?? "";
      profileDraft.website_url = value.website_url ?? "";
      profileDraft.location = value.location ?? "";
      profileDraft.profile_visibility =
        value.profile_visibility === "members" || value.profile_visibility === "private"
          ? value.profile_visibility
          : "public";
      profileDraft.show_activity = value.show_activity;
      if (currentUser && currentUser.username === value.username) {
        profileDraft.interface_theme =
          currentUser.interface_theme === "light" || currentUser.interface_theme === "colorful"
            ? (currentUser.interface_theme as InterfaceTheme)
            : "system";
        // 已加载的旧账号资料不能覆盖本浏览器的本次语言选择。
        profileDraft.locale = currentLocale.value;
      }
    },
    { immediate: true },
  );

  // 顶栏/独立页面的语言切换同步到资料草稿；只有主动保存资料时才沿原接口提交。
  watch(currentLocale, (locale) => { profileDraft.locale = locale; });

  // saveProfile 用途：保存当前账号的公开资料和界面偏好；无参数，副作用是调用资料接口、刷新缓存和本地偏好。
  async function saveProfile() {
    const submittedLocale = profileDraft.locale;
    const localeBeforeSave = currentLocale.value;
    const payload: UserProfileUpdateRequest = {
      display_name: profileDraft.display_name.trim() || null,
      bio: profileDraft.bio.trim() || null,
      website_url: profileDraft.website_url.trim() || null,
      location: profileDraft.location.trim() || null,
      profile_visibility: profileDraft.profile_visibility,
      show_activity: profileDraft.show_activity,
      interface_theme: profileDraft.interface_theme,
      locale: profileDraft.locale,
    };

    profileStatus.value = "";
    try {
      await updateProfileMutation.mutateAsync(payload);
      // 保存过程中如用户又手动切换，以更新的本地选择为准。
      if (currentLocale.value === localeBeforeSave) setLocale(submittedLocale);
      setInterfaceTheme(profileDraft.interface_theme);
      await refreshProfile();
      profileStatus.value = "资料设置已保存。";
    } catch (error) {
      profileStatus.value = profileErrorMessage(error);
    }
  }

  // submitPasswordChange 用途：在个人中心提交密码修改；读取当前密码和两次新密码输入，成功后清空密码字段并展示状态。
  // 关键参数：无显式参数，依赖当前表单响应式状态；返回值为空，副作用是调用密码修改接口并更新本地提示文案。
  async function submitPasswordChange() {
    passwordError.value = "";
    passwordStatus.value = "";
    if (!currentPassword.value || newPassword.value.length < 8) {
      passwordError.value = "请输入当前密码，并确保新密码至少 8 位。";
      return;
    }

    if (newPassword.value !== confirmNewPassword.value) {
      passwordError.value = "两次输入的新密码不一致。";
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        current_password: currentPassword.value,
        new_password: newPassword.value,
      });
      currentPassword.value = "";
      newPassword.value = "";
      confirmNewPassword.value = "";
      passwordStatus.value = "密码已更新。";
    } catch (error) {
      passwordError.value = accountErrorMessage(error, "密码修改失败，请稍后再试。");
    }
  }

  // requestEmailChange 用途：请求登录邮箱变更确认令牌；读取新邮箱和当前密码，成功后提示用户查收令牌。
  // 关键参数：无显式参数，依赖邮箱表单响应式状态；返回值为空，副作用是调用邮箱变更请求接口并清空密码输入。
  async function requestEmailChange() {
    emailError.value = "";
    emailStatus.value = "";
    if (!newEmail.value.trim() || !emailPassword.value) {
      emailError.value = "请输入新邮箱和当前密码。";
      return;
    }

    try {
      const response = await requestEmailChangeMutation.mutateAsync({
        new_email: newEmail.value.trim(),
        password: emailPassword.value,
      });
      emailPassword.value = "";
      emailStatusAddress.value = response.email;
      emailStatus.value = "确认令牌已发送至 {email}，请查收后在下方输入。";
    } catch (error) {
      emailError.value = accountErrorMessage(error, "邮箱变更请求失败，请稍后再试。");
    }
  }

  // confirmEmailChange 用途：确认登录邮箱变更；读取邮件令牌，成功后清空邮箱草稿并刷新当前用户缓存。
  // 关键参数：无显式参数，依赖邮箱确认表单状态；返回值为空，副作用是调用邮箱确认接口并更新页面提示。
  async function confirmEmailChange() {
    emailError.value = "";
    emailStatus.value = "";
    if (!emailToken.value.trim()) {
      emailError.value = "请输入邮箱确认令牌。";
      return;
    }

    try {
      const user = await confirmEmailChangeMutation.mutateAsync({ token: emailToken.value.trim() });
      emailToken.value = "";
      newEmail.value = "";
      emailStatusAddress.value = user.email ?? "";
      emailStatus.value = "邮箱已更新为 {email}。";
    } catch (error) {
      emailError.value = accountErrorMessage(error, "邮箱确认失败，请检查令牌。");
    }
  }

  return {
    profileDraft, profileStatus, updateProfileMutation, saveProfile,
    currentPassword, newPassword, confirmNewPassword, passwordStatus, passwordError, submitPasswordChange,
    newEmail, emailPassword, emailToken, emailStatus, emailStatusAddress, emailError,
    requestEmailChange, confirmEmailChange, accountSettingsBusy,
  };
}

// accountErrorMessage 用途：把账号设置接口错误转换成用户可读文案；参数为异常对象和兜底文案，返回错误字符串且无副作用。
function accountErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "invalid_credentials") {
      return "当前密码不正确。";
    }

    if (error.code === "invalid_email_change_token") {
      return "邮箱确认令牌无效或已过期。";
    }

    if (error.code === "email_exists") {
      return "该邮箱已被其他账号使用。";
    }

    if (error.code === "validation_error") {
      return "输入格式不正确，请检查后重试。";
    }
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

// profileErrorMessage 用途：把资料保存错误转换成用户可读文案；参数为异常对象，返回错误字符串且无副作用。
function profileErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "invalid_profile_url") {
      return "个人链接必须以 http:// 或 https:// 开头。";
    }
    if (error.code === "invalid_profile_field") {
      return "资料字段过长，请缩短后再保存。";
    }
  }

  return "资料保存失败，请稍后重试。";
}
