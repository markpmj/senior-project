// Project images in Supabase Storage, uploaded and deleted by the browser with
// the signed-in user's own session. The bucket's policies only allow paths
// inside the user's folder (<user id>/…), and the API only accepts such paths.

import type { SupabaseClient } from "@supabase/supabase-js";
import { imagePath, imageProblem, readImageSize } from "../lib/images.ts";
import { ApiError } from "./apiClient.ts";
import type { MediaStorage } from "./httpApi.ts";

export const MEDIA_BUCKET = "project-media";

export function createSupabaseStorage(supabase: SupabaseClient): MediaStorage {
  const bucket = () => supabase.storage.from(MEDIA_BUCKET);

  return {
    publicUrl: (path) => bucket().getPublicUrl(path).data.publicUrl,

    async upload(projectId, file) {
      const problem = imageProblem(file);
      if (problem) throw new ApiError(400, "invalid_image", problem);

      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) throw new ApiError(401, "unauthorized", "Sign in to continue.");

      const path = imagePath(userId, projectId, file.type);
      const [size, result] = await Promise.all([
        readImageSize(file),
        bucket().upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false }),
      ]);
      if (result.error) {
        throw new ApiError(400, "upload_failed", `Couldn't upload ${file.name}: ${result.error.message}`);
      }
      return { path, ...size };
    },

    async remove(paths) {
      if (paths.length === 0) return;
      const { error } = await bucket().remove(paths);
      if (error) throw error;
    },
  };
}
