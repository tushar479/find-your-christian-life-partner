"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  removePhotoAction,
  setPrimaryPhotoAction,
  type PhotoActionResult,
} from "../actions";
import type { PhotoFramingStatus } from "@/lib/photos/framing";

export type PhotoManagementPhoto = {
  id: string;
  is_primary: boolean;
  display_order: number;
  review_status: string;
  rejection_reason_to_member: string | null;
};

const MAX_ACTIVE_PHOTOS = 5;
const MAX_FILE_BYTES = 10_000_000;
const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function photoManagementCapabilities(
  canEdit: boolean,
  activePhotoCount: number,
) {
  const photoLimitReached = activePhotoCount >= MAX_ACTIVE_PHOTOS;
  return {
    canAddPhoto: canEdit && !photoLimitReached,
    photoLimitReached,
  };
}

export function photoCollectionState(
  activePhotoCount: number,
): "empty" | "active" {
  return activePhotoCount === 0 ? "empty" : "active";
}

type UploadFeedback = {
  kind: "success" | "pending" | "error";
  message: string;
};

export function validatePhotoFile(
  file: Pick<File, "type" | "size"> | null,
): string | null {
  if (!file) {
    return "Choose a photo before uploading.";
  }
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    return "Choose a JPEG, PNG, or WebP image.";
  }
  if (file.size < 1) {
    return "The selected file is empty.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return "Choose a photo no larger than 10 MB.";
  }
  return null;
}

export function getUploadFeedback(
  status: number,
  code: string | null,
): UploadFeedback {
  if (status === 201) {
    return {
      kind: "success",
      message: "Photo uploaded successfully. It will be reviewed.",
    };
  }
  if (status === 202 || status >= 500 || code === "upload_in_progress") {
    return {
      kind: "pending",
      message:
        "We couldn't confirm completion yet. Your upload is kept pending; check its status using the same file.",
    };
  }

  const messages: Record<string, string> = {
    unauthenticated: "Your session has expired. Sign in again to continue.",
    email_unconfirmed: "Confirm your email before uploading a photo.",
    forbidden: "This upload request could not be verified.",
    invalid_input: "The upload request was invalid. Choose the file again.",
    invalid_multipart: "The selected file could not be read. Choose it again.",
    payload_too_large: "The upload is too large. Choose a smaller photo.",
    invalid_content_type: "Choose a JPEG, PNG, or WebP image.",
    empty_file: "The selected file is empty.",
    file_too_large: "Choose a photo no larger than 10 MB.",
    unsupported_format: "Choose a JPEG, PNG, or WebP image.",
    invalid_image: "This image could not be opened. Choose a different photo.",
    animated_image: "Animated images are not supported.",
    image_too_small: "Choose a larger, clearer photo.",
    image_too_large_to_decode: "This image could not be processed.",
    photo_limit_reached: "You already have the maximum of five active photos.",
    ineligible: "Photo editing is unavailable for your current profile.",
    operation_expired: "This upload expired. Choose the photo again to start over.",
    compression_failed: "This photo could not be processed. Choose another image.",
  };

  if (status === 401) {
    return { kind: "error", message: messages.unauthenticated };
  }
  if (status === 403 && code === "email_unconfirmed") {
    return { kind: "error", message: messages.email_unconfirmed };
  }

  return {
    kind: "error",
    message: messages[code ?? ""] ?? "The photo could not be uploaded. Try again.",
  };
}

export function reviewStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Changes requested";
    default:
      return "Review status unavailable";
  }
}

export function memberRejectionReason(
  status: string,
  reason: string | null,
): string | null {
  return status === "rejected" && reason?.trim() ? reason : null;
}

export async function confirmPhotoRemoval(
  photoId: string,
  confirmRemoval: (message: string) => boolean,
  remove: (id: string) => Promise<PhotoActionResult>,
): Promise<PhotoActionResult | { cancelled: true }> {
  if (
    !confirmRemoval(
      "Remove this photo from your profile? This cannot be undone.",
    )
  ) {
    return { cancelled: true };
  }
  return remove(photoId);
}

function actionMessage(
  result: PhotoActionResult,
  action: "primary" | "remove",
): string {
  if (result.ok) {
    return action === "primary"
      ? "Primary photo updated."
      : "Photo removed from your profile.";
  }
  if (result.code === "profile_locked") {
    return "Your profile is read-only, so photo changes are unavailable.";
  }
  if (result.code === "photo_not_found") {
    return "This photo is no longer active. Refresh the page and try again.";
  }
  if (result.code === "active_member_requires_approved_photo") {
    return "At least one approved photo must remain on your profile.";
  }
  if (result.code === "unauthenticated" || result.code === "email_unconfirmed") {
    return "Your session needs attention. Sign in again to continue.";
  }
  if (result.code === "unavailable") {
    return "Photo management is temporarily unavailable. Try again later.";
  }
  return "The photo change could not be completed. Try again.";
}

export default function PhotoManagementClient({
  canEdit,
  isActiveMember,
  photos,
  readOnlyMessage,
}: {
  canEdit: boolean;
  isActiveMember: boolean;
  photos: PhotoManagementPhoto[];
  readOnlyMessage: string | null;
}) {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadPhase, setUploadPhase] = useState<
    "idle" | "uploading" | "pending"
  >("idle");
  const [uploadMessage, setUploadMessage] = useState("");
  const [framingStatus, setFramingStatus] =
    useState<PhotoFramingStatus | "analyzing" | null>(null);
  const [manualReviewRequested, setManualReviewRequested] = useState(false);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string | null>(
    null,
  );
  const [actionMessageText, setActionMessageText] = useState("");
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const uploadInFlight = useRef(false);
  const actionInFlight = useRef(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const selectedPreviewUrlRef = useRef<string | null>(null);
  const { photoLimitReached: isAtPhotoLimit } = photoManagementCapabilities(
    canEdit,
    photos.length,
  );
  const collectionState = photoCollectionState(photos.length);
  const approvedPhotoCount = photos.filter(
    (photo) => photo.review_status === "approved",
  ).length;
  const isFirstPhoto = !isActiveMember && photos.length === 0;

  useEffect(() => {
    return () => {
      if (selectedPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedPreviewUrlRef.current);
      }
    };
  }, []);

  function framingFeedback(status: PhotoFramingStatus | "analyzing"): string {
    if (status === "analyzing") {
      return "Analyzing the photo framing...";
    }
    if (status === "likely_full_body") {
      return "Your full-body photo is ready for review.";
    }
    if (status === "likely_cropped") {
      return "Please upload a photograph showing you from head to toe.";
    }
    if (status === "uncertain") {
      return "We couldn't automatically verify your photograph. You can submit it for manual review.";
    }
    return "We couldn't clearly identify a person in this photograph. Please try another photo or request manual review.";
  }

  async function submitUpload() {
    if (uploadInFlight.current) {
      return;
    }
    const file = selectedFile;
    if (!file) {
      setUploadMessage("Choose a photo before uploading.");
      return;
    }
    const validationMessage = validatePhotoFile(file);
    if (validationMessage) {
      setUploadMessage(validationMessage);
      return;
    }
    if (isAtPhotoLimit && uploadPhase !== "pending") {
      setUploadMessage("You already have the maximum of five active photos.");
      return;
    }
    if (
      isFirstPhoto &&
      (framingStatus === "analyzing" ||
        framingStatus === null ||
        ((framingStatus === "likely_cropped" ||
          framingStatus === "uncertain" ||
          framingStatus === "no_person") &&
          !manualReviewRequested))
    ) {
      setUploadMessage(
        framingStatus === "analyzing"
          ? "Wait for the photo framing analysis to finish."
          : framingStatus === "likely_cropped"
            ? "Please upload a photograph showing you from head to toe, or request manual review."
            : "Analyze this photo first or request manual review.",
      );
      return;
    }

    let key = idempotencyKey.current;
    if (!key) {
      try {
        key = crypto.randomUUID();
      } catch {
        setUploadMessage("Secure uploads are unavailable in this browser.");
        return;
      }
      idempotencyKey.current = key;
    }

    uploadInFlight.current = true;
    setUploadPhase("uploading");
    setUploadMessage("Uploading your photo...");

    try {
      const body = new FormData();
      body.append("photo", file);
      if (isFirstPhoto) {
        body.append(
          "framing_status",
          framingStatus === "likely_full_body" ||
            framingStatus === "likely_cropped" ||
            framingStatus === "uncertain" ||
            framingStatus === "no_person"
            ? framingStatus
            : "uncertain",
        );
        body.append(
          "manual_review_requested",
          manualReviewRequested ? "true" : "false",
        );
      }
      const response = await fetch("/api/photos", {
        method: "POST",
        body,
        credentials: "same-origin",
        headers: { "Idempotency-Key": key },
        cache: "no-store",
      });

      let responseCode: string | null = null;
      try {
        const payload: unknown = await response.json();
        if (
          payload &&
          typeof payload === "object" &&
          "code" in payload &&
          typeof payload.code === "string"
        ) {
          responseCode = payload.code;
        }
      } catch {
        responseCode = null;
      }

      const feedback = getUploadFeedback(response.status, responseCode);
      setUploadMessage(feedback.message);
      if (feedback.kind === "success") {
        idempotencyKey.current = null;
        setSelectedFile(null);
        setFramingStatus(null);
        setManualReviewRequested(false);
        if (selectedPreviewUrlRef.current) {
          URL.revokeObjectURL(selectedPreviewUrlRef.current);
          selectedPreviewUrlRef.current = null;
        }
        setSelectedPreviewUrl(null);
        if (fileInput.current) {
          fileInput.current.value = "";
        }
        setUploadPhase("idle");
        router.refresh();
      } else if (feedback.kind === "pending") {
        setUploadPhase("pending");
      } else {
        idempotencyKey.current = null;
        setUploadPhase("idle");
      }
    } catch {
      setUploadPhase("pending");
      setUploadMessage(
        "We couldn't confirm completion. Check the upload status before starting another upload.",
      );
    } finally {
      uploadInFlight.current = false;
    }
  }

  async function runPhotoAction(
    photoId: string,
    action: "primary" | "remove",
  ) {
    if (actionInFlight.current) {
      return;
    }

    actionInFlight.current = true;
    setActiveAction(photoId);
    setActionMessageText("");
    try {
      const result =
        action === "primary"
          ? await setPrimaryPhotoAction(photoId)
          : await confirmPhotoRemoval(
              photoId,
              (message) => window.confirm(message),
              removePhotoAction,
            );

      if ("cancelled" in result) {
        return;
      }
      setActionMessageText(actionMessage(result, action));
    } catch {
      setActionMessageText(
        "The photo change could not be completed. Refresh the page and try again.",
      );
    } finally {
      actionInFlight.current = false;
      setActiveAction(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
              Profile photos
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#18314f]">
              Your Profile Photos
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              {photos.length} of {MAX_ACTIVE_PHOTOS} active photos
            </p>
          </div>
          <Link
            className="inline-flex min-h-11 w-fit items-center rounded-lg border border-[#d8d2c7] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/onboarding/review"
          >
            Back to Profile Summary
          </Link>
        </div>
        {readOnlyMessage && (
          <p className="mt-5 rounded-xl border border-[#e8e4dc] bg-[#fbf8f0] p-4 text-sm leading-6 text-[#18314f]">
            {readOnlyMessage}
          </p>
        )}
        {isActiveMember && (
          <p className="mt-4 rounded-xl border border-[#e8e4dc] bg-[#fbf8f0] p-4 text-sm leading-6 text-[#18314f]">
            Your approved photos remain active while a new photo is pending
            review. You can only make an approved photo primary, and at least
            one approved photo must remain on your profile.
          </p>
        )}
      </header>

      {canEdit && (
        <section
          aria-labelledby="upload-photo-heading"
          className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-8"
        >
          <h3
            className="text-lg font-semibold text-[#18314f]"
            id="upload-photo-heading"
          >
            {isFirstPhoto
              ? "Full-Body Photograph (Required)"
              : isActiveMember
                ? "Add a replacement photo"
                : "Add a photo"}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            {isFirstPhoto
              ? "Upload a clear, recent photograph showing you from head to toe."
              : "Choose one JPEG, PNG, or WebP image up to 10 MB. New uploads remain private until reviewed."}
          </p>
          {isAtPhotoLimit ? (
            <p className="mt-4 rounded-lg border border-[#e8e4dc] bg-[#faf9f7] p-3 text-sm text-slate-700">
              You have reached the five-photo limit. Remove an active photo
              before adding another.
            </p>
          ) : (
            <>
              <label
                className="mt-4 block text-sm font-semibold text-[#18314f]"
                htmlFor="profile-photo-file"
              >
                Choose a photo
              </label>
              <input
                accept="image/jpeg,image/png,image/webp"
                aria-describedby="photo-file-help"
                className="mt-2 block min-h-11 w-full rounded-lg border border-[#d8d2c7] bg-white p-2 text-sm text-slate-800 file:mr-3 file:min-h-9 file:rounded-md file:border-0 file:bg-[#f1eee7] file:px-3 file:font-semibold file:text-[#18314f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={uploadPhase !== "idle"}
                id="profile-photo-file"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0] ?? null;
                  setSelectedFile(file);
                  if (selectedPreviewUrlRef.current) {
                    URL.revokeObjectURL(selectedPreviewUrlRef.current);
                    selectedPreviewUrlRef.current = null;
                  }
                  if (file) {
                    selectedPreviewUrlRef.current = URL.createObjectURL(file);
                    setSelectedPreviewUrl(selectedPreviewUrlRef.current);
                  } else {
                    setSelectedPreviewUrl(null);
                  }
                  setManualReviewRequested(false);
                  setFramingStatus(file && isFirstPhoto ? "analyzing" : null);
                  if (uploadPhase !== "pending") {
                    idempotencyKey.current = null;
                  }
                  setUploadMessage(
                    file
                      ? validatePhotoFile(file) ??
                          (isFirstPhoto
                            ? "Analyzing the photo framing..."
                            : "Ready when you are. Select Upload Photo to continue.")
                      : "",
                  );
                  if (file && isFirstPhoto && !validatePhotoFile(file)) {
                    void import("@/lib/photos/browser-framing")
                      .then(({ analyzePhotoFraming }) =>
                        analyzePhotoFraming(file),
                      )
                      .then((status) => {
                        setFramingStatus(status);
                        setUploadMessage(framingFeedback(status));
                      })
                      .catch(() => {
                        setFramingStatus("uncertain");
                        setUploadMessage(
                          "We couldn't automatically verify your photograph. You can submit it for manual review.",
                        );
                      });
                  }
                }}
                ref={fileInput}
                type="file"
              />
              <p className="mt-2 text-xs leading-5 text-slate-600" id="photo-file-help">
                Use a recent, clear photo of yourself. Avoid group photos,
                screenshots, and heavy filters.
              </p>
              {selectedFile && (
                <>
                  {selectedPreviewUrl && (
                    <div className="relative mt-3 aspect-[4/5] max-h-96 max-w-sm overflow-hidden rounded-xl border border-[#e8e4dc] bg-[#f1eee7]">
                      {/* The browser-created URL is an ephemeral local preview. */}
                      <Image
                        alt="Selected profile photo preview"
                        className="object-contain"
                        fill
                        sizes="(max-width: 640px) 100vw, 384px"
                        src={selectedPreviewUrl}
                        unoptimized
                      />
                    </div>
                  )}
                  <dl className="mt-3 grid gap-1 text-sm text-slate-700 sm:grid-cols-3">
                    <div>
                      <dt className="font-semibold">Filename</dt>
                      <dd className="break-all">{selectedFile.name}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">File type</dt>
                      <dd>{selectedFile.type || "Unknown"}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">File size</dt>
                      <dd>{(selectedFile.size / 1_000_000).toFixed(2)} MB</dd>
                    </div>
                  </dl>
                </>
              )}
              {isFirstPhoto && framingStatus && framingStatus !== "likely_full_body" && (
                <label className="mt-4 flex min-h-11 items-start gap-3 rounded-lg border border-[#e8e4dc] p-3 text-sm leading-6 text-slate-700">
                  <input
                    checked={manualReviewRequested}
                    className="mt-1 size-4"
                    disabled={uploadPhase !== "idle"}
                    onChange={(event) =>
                      setManualReviewRequested(event.currentTarget.checked)
                    }
                    type="checkbox"
                  />
                  <span>
                    Request manual review instead of repeating this photo
                  </span>
                </label>
              )}
              <button
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={
                  uploadPhase === "uploading" ||
                  !selectedFile ||
                  Boolean(validatePhotoFile(selectedFile))
                }
                onClick={() => void submitUpload()}
                type="button"
              >
                {uploadPhase === "uploading"
                  ? "Uploading..."
                  : uploadPhase === "pending"
                    ? "Check upload status"
                    : isFirstPhoto
                      ? "Upload Full-Body Photo"
                      : "Upload Photo"}
              </button>
              <p aria-live="polite" className="mt-3 min-h-6 text-sm text-[#18314f]" role="status">
                {uploadMessage}
              </p>
            </>
          )}
        </section>
      )}

      {actionMessageText && (
        <p
          aria-live="polite"
          className="rounded-xl border border-[#e8e4dc] bg-white p-4 text-sm text-[#18314f]"
          role="status"
        >
          {actionMessageText}
        </p>
      )}

      {collectionState === "empty" ? (
        <section className="rounded-2xl border border-[#e8e4dc] bg-white p-6 text-center shadow-sm sm:p-10">
          <h3 className="text-lg font-semibold text-[#18314f]">
            No active photos yet
          </h3>
          <p className="mt-2 text-sm text-slate-700">
            Add a clear photo to help complete your private profile.
          </p>
        </section>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => {
            const rejectionReason = memberRejectionReason(
              photo.review_status,
              photo.rejection_reason_to_member,
            );
            return (
              <li
                className="overflow-hidden rounded-2xl border border-[#e8e4dc] bg-white shadow-sm"
                key={photo.id}
              >
                <PhotoPreview photo={photo} />
                <div className="space-y-3 p-4">
                  {rejectionReason && (
                    <div className="rounded-lg border border-[#e8e4dc] bg-[#fbf8f0] p-3">
                      <p className="text-sm font-semibold text-[#18314f]">
                        Feedback
                      </p>
                      <p className="mt-1 text-sm leading-6 text-slate-700">
                        {rejectionReason}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {photo.is_primary && (
                      <span className="rounded-full border border-[#c8a562] bg-[#fbf8f0] px-3 py-1 text-xs font-semibold text-[#5b431e]">
                        Primary photo
                      </span>
                    )}
                    <span className="rounded-full border border-[#d8d2c7] bg-[#faf9f7] px-3 py-1 text-xs font-semibold text-[#18314f]">
                      {reviewStatusLabel(photo.review_status)}
                    </span>
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!photo.is_primary &&
                        (!isActiveMember ||
                          photo.review_status === "approved") && (
                        <button
                          className="inline-flex min-h-11 items-center rounded-lg border border-[#d8d2c7] px-4 py-2 font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={activeAction !== null}
                          onClick={() =>
                            void runPhotoAction(photo.id, "primary")
                          }
                          type="button"
                        >
                          {activeAction === photo.id
                            ? "Saving..."
                            : "Set as primary"}
                        </button>
                      )}
                      {(!isActiveMember ||
                        photo.review_status !== "approved" ||
                        approvedPhotoCount > 1) && (
                        <button
                          className="inline-flex min-h-11 items-center rounded-lg border border-[#b45a50] px-4 py-2 font-semibold text-[#8b3028] hover:bg-[#fff7f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={activeAction !== null}
                          onClick={() => void runPhotoAction(photo.id, "remove")}
                          type="button"
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PhotoPreview({ photo }: { photo: PhotoManagementPhoto }) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const loadPreview = useCallback(async () => {
    const response = await fetch(
      `/api/photos/${encodeURIComponent(photo.id)}/preview`,
      { credentials: "same-origin", cache: "no-store" },
    );
    const payload: unknown = await response.json();
    if (
      !response.ok ||
      !payload ||
      typeof payload !== "object" ||
      !("ok" in payload && payload.ok === true) ||
      !("url" in payload && typeof payload.url === "string") ||
      !("expiresInSeconds" in payload && payload.expiresInSeconds === 60)
    ) {
      throw new Error("preview_unavailable");
    }

    const url = new URL(payload.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("preview_unavailable");
    }
    return url.href;
  }, [photo.id]);

  const refreshPreview = useCallback(async () => {
    setPreviewState("loading");
    try {
      setPreviewUrl(await loadPreview());
      setPreviewState("ready");
    } catch {
      setPreviewUrl(null);
      setPreviewState("unavailable");
    }
  }, [loadPreview]);

  useEffect(() => {
    let active = true;
    void loadPreview().then(
      (url) => {
        if (active) {
          setPreviewUrl(url);
          setPreviewState("ready");
        }
      },
      () => {
        if (active) {
          setPreviewUrl(null);
          setPreviewState("unavailable");
        }
      },
    );
    return () => {
      active = false;
    };
  }, [loadPreview]);

  return (
    <div className="relative aspect-[4/5] overflow-hidden bg-[#f1eee7]">
      {previewUrl ? (
        <Image
          alt={`Your profile photo ${photo.display_order}${photo.is_primary ? ", currently primary" : ""}`}
          className="object-cover"
          fill
          onError={() => {
            setPreviewUrl(null);
            setPreviewState("unavailable");
          }}
          sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
          src={previewUrl}
          unoptimized
        />
      ) : (
        <div
          className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-600"
          role="status"
        >
          {previewState === "loading"
            ? "Loading private preview..."
            : "This photo preview is unavailable right now."}
        </div>
      )}
      {previewState !== "loading" && (
        <button
          className="absolute bottom-3 right-3 inline-flex min-h-11 items-center rounded-lg border border-[#d8d2c7] bg-white/95 px-3 py-2 text-sm font-semibold text-[#18314f] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          onClick={() => void refreshPreview()}
          type="button"
        >
          Refresh preview
        </button>
      )}
    </div>
  );
}
