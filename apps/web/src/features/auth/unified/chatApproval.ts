import { getRefreshToken } from "@/shared/api/client";
import { trustedChatFinish } from "@/shared/router/authReturn";

import { approveUnifiedChat } from "./api";
import { isRecord, mainAuthOrigin } from "./protocol";

let failed: { interactionId: string; cause: unknown } | undefined;

/** 校验同一交互的审批结果，只把一次码 POST 到受信的同源地址。返回表单供离页或超时清理。 */
export function submitChatApproval(interactionId: string, approval: unknown): HTMLFormElement {
  if (!isRecord(approval) || approval.interaction_id !== interactionId
    || typeof approval.approval_code !== "string"
    || !/^[A-Za-z0-9_-]{32,128}$/.test(approval.approval_code)) {
    throw new Error("invalid_approval");
  }
  const finish = trustedChatFinish(approval.finish_url, window.location.origin);
  if (!finish) throw new Error("invalid_finish");
  const form = document.createElement("form");
  form.method = "POST";
  form.action = finish;
  form.hidden = true;
  for (const [name, value] of Object.entries({ interaction_id: interactionId, approval_code: approval.approval_code })) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  try {
    form.submit();
    return form;
  } catch (error) {
    form.remove();
    throw error;
  }
}

/** 直达授权页只需中央 Cookie。旧凭据迁移、非主域或嵌入页保留原路由。 */
export async function startChatApproval(interactionId: string): Promise<void> {
  const entry = location.href;
  try {
    if (getRefreshToken() || location.origin !== mainAuthOrigin()) return;
    const approval = await approveUnifiedChat(interactionId);
    if (location.href !== entry) return;
    const form = submitChatApproval(interactionId, approval);
    // 成功时当前文档随导航释放。浏览器未离页时交给原错误页显式重试，绝不自动再签一次码。
    await new Promise<void>(resolve => window.setTimeout(resolve, 10_000));
    form.remove();
    failed = { interactionId, cause: new Error("chat_navigation_timeout") };
  } catch (cause) {
    failed = { interactionId, cause };
  }
}

/** 原页面接手一次直达失败，沿用相同的登录、拒绝和重试分支。 */
export function takeChatApprovalFailure(interactionId: string): { cause: unknown } | undefined {
  const outcome = failed;
  failed = undefined;
  return outcome?.interactionId === interactionId ? outcome : undefined;
}
