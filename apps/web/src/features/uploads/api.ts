import { circleWriteSignal } from "@/features/auth/circleSession";
import { apiRequest } from "@/shared/api/client";

import type { UserPublic } from "@/features/auth/model";
import { preparePostAttachmentFile } from "./imageCompression";
import type { UploadKind, UploadResponse } from "./model";

/**
 * Uploads a composer attachment through the shared API client.
 * Key parameters: `file` is the selected browser file and `kind` controls backend upload usage. Return value: upload metadata.
 * Side effect: may downscale large post images before sending multipart data to the backend.
 */
export async function uploadFile(file: File, kind: UploadKind = "post_attachment"): Promise<UploadResponse> {
  // 压图之前锁定圈子会话。空间图片仍使用专属用途；后台目录图标不接入圈子的中止信号。
  const session = kind === "post_attachment" || kind === "space_image" ? circleWriteSignal() : undefined;
  const uploadFile = session ? await preparePostAttachmentFile(file) : file;
  const formData = new FormData();
  formData.append("file", uploadFile);
  formData.append("kind", kind);
  return apiRequest<UploadResponse>("/uploads", {
    method: "POST",
    body: formData,
    ...(session ? { signal: kind === "space_image" ? AbortSignal.any([session, AbortSignal.timeout(30_000)]) : session } : {}),
  });
}

/**
 * Uploads an avatar image through the shared API client.
 * Key parameter: `file` is the selected browser file. Return value: refreshed public user data.
 * Side effect: sends multipart data to the backend without post-attachment compression.
 */
export function uploadAvatar(file: File): Promise<UserPublic> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<UserPublic>("/uploads/avatar", {
    method: "POST",
    body: formData,
  });
}
