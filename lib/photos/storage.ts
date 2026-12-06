import "server-only";

export const PHOTO_STORAGE_BUCKET = "profile-photos";
export const SIGNED_PREVIEW_TTL_SECONDS = 300;

export type PhotoStorageFailure =
  | "conflict"
  | "not_found"
  | "permission_denied"
  | "rate_limited"
  | "timeout"
  | "unavailable";

export type PhotoStorageResult =
  | { ok: true }
  | { ok: false; category: PhotoStorageFailure };

export type SignedPreviewResult =
  | { ok: true; signedUrl: string }
  | { ok: false; category: PhotoStorageFailure };

interface StorageErrorLike {
  statusCode?: number | string;
  message?: string;
}

interface StorageBucket {
  upload(
    path: string,
    file: Buffer,
    options: { contentType: string; upsert: false },
  ): Promise<{ data: unknown; error: StorageErrorLike | null }>;
  createSignedUrl(
    path: string,
    expiresIn: number,
  ): Promise<{
    data: { signedUrl: string } | null;
    error: StorageErrorLike | null;
  }>;
  remove(
    paths: string[],
  ): Promise<{ data: unknown; error: StorageErrorLike | null }>;
}

type StorageClient = {
  from(bucketId: string): StorageBucket;
};

function mapStorageFailure(error: StorageErrorLike): PhotoStorageFailure {
  const statusCode = String(error.statusCode ?? "");
  if (statusCode === "409" || statusCode.toLowerCase() === "duplicate") {
    return "conflict";
  }
  if (statusCode === "404" || statusCode.toLowerCase() === "not found") {
    return "not_found";
  }
  if (statusCode === "401" || statusCode === "403") {
    return "permission_denied";
  }
  if (statusCode === "408" || statusCode.toLowerCase() === "timeout") {
    return "timeout";
  }
  if (statusCode === "429") {
    return "rate_limited";
  }
  return "unavailable";
}

export function createPhotoStorage(client: StorageClient) {
  const bucket: StorageBucket = client.from(PHOTO_STORAGE_BUCKET);

  return {
    async upload(path: string, buffer: Buffer): Promise<PhotoStorageResult> {
      try {
        const { error } = await bucket.upload(path, buffer, {
          contentType: "image/webp",
          upsert: false,
        });
        return error
          ? { ok: false, category: mapStorageFailure(error) }
          : { ok: true };
      } catch {
        return { ok: false, category: "unavailable" };
      }
    },

    async createSignedPreview(
      path: string,
    ): Promise<SignedPreviewResult> {
      try {
        const { data, error } = await bucket.createSignedUrl(
          path,
          SIGNED_PREVIEW_TTL_SECONDS,
        );
        if (error) {
          return { ok: false, category: mapStorageFailure(error) };
        }
        if (!data?.signedUrl) {
          return { ok: false, category: "unavailable" };
        }
        return { ok: true, signedUrl: data.signedUrl };
      } catch {
        return { ok: false, category: "unavailable" };
      }
    },

    async remove(path: string): Promise<PhotoStorageResult> {
      try {
        const { error } = await bucket.remove([path]);
        if (!error || mapStorageFailure(error) === "not_found") {
          return { ok: true };
        }
        return { ok: false, category: mapStorageFailure(error) };
      } catch {
        return { ok: false, category: "unavailable" };
      }
    },
  };
}
