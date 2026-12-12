import "server-only";

import type { getOnboardingAccess } from "@/lib/onboarding/auth";
import {
  PhotoProcessingError,
  type PhotoSource,
} from "./validation";
import type { ProcessedPhoto } from "./processing";
import type { PhotoStorageResult } from "./storage";

type OnboardingAccess = Awaited<ReturnType<typeof getOnboardingAccess>>;

export interface PhotoRpcResult {
  data: unknown;
  error?: { message?: string } | null;
}

export interface PhotoUploadRpc {
  reserve(idempotencyKey: string): PromiseLike<PhotoRpcResult>;
  claim(operationId: string): PromiseLike<PhotoRpcResult>;
  begin(
    operationId: string,
    processingLeaseToken: string,
    priorUploadLeaseToken: string | null,
  ): PromiseLike<PhotoRpcResult>;
  reconcile(operationId: string): PromiseLike<PhotoRpcResult>;
  confirm(operationId: string): PromiseLike<PhotoRpcResult>;
  fail(
    operationId: string,
    failureCode: "processing_failed",
  ): PromiseLike<PhotoRpcResult>;
  finalize(operationId: string): PromiseLike<PhotoRpcResult>;
  setFraming?(
    photoId: string,
    framingStatus: "likely_full_body" | "likely_cropped" | "uncertain" | "no_person",
    manualReviewRequested: boolean,
  ): PromiseLike<PhotoRpcResult>;
}

export interface PhotoUploadServiceDependencies {
  rpc: PhotoUploadRpc;
  uploadStorageObject(
    path: string,
    buffer: Buffer,
  ): Promise<PhotoStorageResult>;
  processPhoto(source: PhotoSource): Promise<ProcessedPhoto>;
  tryAcquireProcessingSlot(): (() => void) | null;
  logFailure(stage: string): void;
}

export type PhotoUploadResult =
  | {
      ok: true;
      code: "uploaded";
      photo: {
        id: string;
        displayOrder: number;
        isPrimary: boolean;
        reviewStatus: string;
      };
    }
  | { ok: true; code: "processing" }
  | {
      ok: false;
      code:
        | "unauthenticated"
        | "email_unconfirmed"
        | "invalid_input"
        | "upload_in_progress"
        | "operation_inactive"
        | "ineligible"
        | "photo_limit_reached"
        | "operation_expired"
        | "invalid_image"
        | "empty_file"
        | "file_too_large"
        | "unsupported_format"
        | "animated_image"
        | "image_too_small"
        | "image_too_large_to_decode"
        | "compression_failed"
        | "unavailable";
    };

interface JsonRecord {
  [key: string]: unknown;
}

interface Reservation {
  operationId: string;
  photoId: string;
  status: string;
}

interface ProcessingClaim {
  processingLeaseToken: string;
  priorUploadLeaseToken: string | null;
}

interface UploadHandoff {
  storagePath: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let activeProcessingSlots = 0;
const MAX_PROCESSING_SLOTS = 2;

export function tryAcquirePhotoProcessingSlot(): (() => void) | null {
  if (activeProcessingSlots >= MAX_PROCESSING_SLOTS) {
    return null;
  }

  activeProcessingSlots += 1;
  let released = false;
  return () => {
    if (!released) {
      activeProcessingSlots -= 1;
      released = true;
    }
  };
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstRow(value: unknown): JsonRecord | null {
  const row = Array.isArray(value) ? value[0] : value;
  return isRecord(row) ? row : null;
}

function rpcError(result: PhotoRpcResult | null): string | null {
  if (!result) {
    return "rpc_unavailable";
  }
  if (result.error) {
    return result.error.message ?? "rpc_unavailable";
  }
  return null;
}

async function callRpc(
  call: () => PromiseLike<PhotoRpcResult>,
  logFailure: (stage: string) => void,
  stage: string,
): Promise<PhotoRpcResult | null> {
  try {
    const result = await call();
    if (result.error) {
      logFailure(stage);
    }
    return result;
  } catch {
    logFailure(stage);
    return null;
  }
}

function readReservation(value: unknown): Reservation | null {
  const row = firstRow(value);
  if (
    !row ||
    typeof row.operation_id !== "string" ||
    !UUID_PATTERN.test(row.operation_id) ||
    typeof row.photo_id !== "string" ||
    !UUID_PATTERN.test(row.photo_id) ||
    typeof row.operation_status !== "string"
  ) {
    return null;
  }

  return {
    operationId: row.operation_id,
    photoId: row.photo_id,
    status: row.operation_status,
  };
}

function readProcessingClaim(value: unknown): ProcessingClaim | null {
  const row = firstRow(value);
  if (
    !row ||
    typeof row.processing_lease_token !== "string" ||
    !UUID_PATTERN.test(row.processing_lease_token) ||
    (row.prior_upload_lease_token !== null &&
      (typeof row.prior_upload_lease_token !== "string" ||
        !UUID_PATTERN.test(row.prior_upload_lease_token)))
  ) {
    return null;
  }

  return {
    processingLeaseToken: row.processing_lease_token,
    priorUploadLeaseToken: row.prior_upload_lease_token,
  };
}

function readUploadHandoff(value: unknown, photoId: string, userId: string) {
  const row = firstRow(value);
  const expectedPath = `${userId}/${photoId}.webp`;
  if (!row || row.storage_path !== expectedPath) {
    return null;
  }

  return { storagePath: expectedPath } satisfies UploadHandoff;
}

function readFinalizedPhoto(value: unknown) {
  const row = firstRow(value);
  if (
    !row ||
    typeof row.photo_id !== "string" ||
    !UUID_PATTERN.test(row.photo_id) ||
    typeof row.display_order !== "number" ||
    !Number.isInteger(row.display_order) ||
    typeof row.is_primary !== "boolean" ||
    typeof row.review_status !== "string" ||
    row.operation_status !== "completed"
  ) {
    return null;
  }

  return {
    id: row.photo_id,
    displayOrder: row.display_order,
    isPrimary: row.is_primary,
    reviewStatus: row.review_status,
  };
}

function mapReservationError(code: string | null): PhotoUploadResult {
  if (code === "email_unconfirmed") {
    return { ok: false, code: "email_unconfirmed" };
  }
  if (code === "account_not_eligible" || code === "profile_not_editable") {
    return { ok: false, code: "ineligible" };
  }
  if (code === "photo_limit_reached") {
    return { ok: false, code: "photo_limit_reached" };
  }
  if (code === "photo_upload_operation_expired") {
    return { ok: false, code: "operation_expired" };
  }
  if (code === "photo_upload_in_progress") {
    return { ok: false, code: "upload_in_progress" };
  }
  return { ok: false, code: "unavailable" };
}

function isReconciliationPending(code: string | null): boolean {
  return (
    code === "photo_upload_in_progress" ||
    code === "photo_upload_reconciliation_grace_active"
  );
}

function processingFailure(
  error: unknown,
  dependencies: PhotoUploadServiceDependencies,
): PhotoUploadResult {
  if (error instanceof PhotoProcessingError) {
    dependencies.logFailure("photo_processing_rejected");
    return { ok: false, code: error.category };
  }

  dependencies.logFailure("photo_processing_failed");
  return { ok: false, code: "unavailable" };
}

export function createPhotoUploadService(
  dependencies: PhotoUploadServiceDependencies,
) {
  async function finalize(
    operationId: string,
    source?: PhotoSource,
  ): Promise<PhotoUploadResult> {
    const result = await callRpc(
      () => dependencies.rpc.finalize(operationId),
      dependencies.logFailure,
      "photo_finalization",
    );
    if (!result || rpcError(result)) {
      const code = rpcError(result);
      if (code === "account_not_eligible" || code === "profile_not_editable") {
        return { ok: false, code: "ineligible" };
      }
      if (code === "photo_limit_reached") {
        return { ok: false, code: "photo_limit_reached" };
      }
      return { ok: false, code: "unavailable" };
    }

    const photo = readFinalizedPhoto(result.data);
    if (!photo) {
      dependencies.logFailure("photo_finalization_response");
      return { ok: false, code: "unavailable" };
    }

    if (source?.framingStatus && dependencies.rpc.setFraming) {
      const setFraming = dependencies.rpc.setFraming;
      const framingResult = await callRpc(
        () =>
          setFraming(
            photo.id,
            source.framingStatus!,
            source.manualReviewRequested === true,
          ),
        dependencies.logFailure,
        "photo_framing_metadata",
      );
      if (!framingResult || rpcError(framingResult)) {
        dependencies.logFailure("photo_framing_metadata");
      }
    }

    return { ok: true, code: "uploaded", photo };
  }

  async function reconcileAndFinalize(
    operationId: string,
    source?: PhotoSource,
  ): Promise<PhotoUploadResult | null> {
    const result = await callRpc(
      () => dependencies.rpc.reconcile(operationId),
      dependencies.logFailure,
      "photo_reconciliation",
    );
    if (!result) {
      return { ok: true, code: "processing" };
    }

    const error = rpcError(result);
    if (!error) {
      return finalize(operationId, source);
    }
    if (isReconciliationPending(error)) {
      return { ok: true, code: "processing" };
    }
    if (error === "photo_upload_operation_expired") {
      return { ok: false, code: "operation_expired" };
    }
    if (error === "photo_storage_object_changed") {
      dependencies.logFailure("photo_reconciliation_object_changed");
      return { ok: false, code: "unavailable" };
    }
    if (error !== "photo_storage_object_invalid") {
      return { ok: true, code: "processing" };
    }

    return null;
  }

  async function processReservedOperation(
    operation: Reservation,
    userId: string,
    source: PhotoSource,
  ): Promise<PhotoUploadResult> {
    const claimResult = await callRpc(
      () => dependencies.rpc.claim(operation.operationId),
      dependencies.logFailure,
      "photo_processing_claim",
    );
    if (!claimResult) {
      return { ok: true, code: "processing" };
    }

    const claimError = rpcError(claimResult);
    if (claimError) {
      if (
        claimError === "photo_processing_already_claimed" ||
        claimError === "photo_upload_in_progress"
      ) {
        return { ok: true, code: "processing" };
      }
      if (claimError === "photo_upload_storage_object_exists") {
        const reconciled = await reconcileAndFinalize(operation.operationId, source);
        return reconciled ?? { ok: true, code: "processing" };
      }
      if (claimError === "photo_upload_operation_expired") {
        return { ok: false, code: "operation_expired" };
      }
      if (
        claimError === "account_not_eligible" ||
        claimError === "profile_not_editable"
      ) {
        return { ok: false, code: "ineligible" };
      }
      return { ok: false, code: "unavailable" };
    }

    const claim = readProcessingClaim(claimResult.data);
    if (!claim) {
      dependencies.logFailure("photo_processing_claim_response");
      return { ok: false, code: "unavailable" };
    }

    let processed: ProcessedPhoto;
    try {
      processed = await dependencies.processPhoto(source);
    } catch (error) {
      const failure = processingFailure(error, dependencies);
      if (
        error instanceof PhotoProcessingError &&
        error.category !== "compression_failed"
      ) {
        const failed = await callRpc(
          () =>
            dependencies.rpc.fail(operation.operationId, "processing_failed"),
          dependencies.logFailure,
          "photo_processing_failure_recording",
        );
        if (!failed || rpcError(failed)) {
          dependencies.logFailure("photo_processing_failure_recording");
        }
      }
      return failure;
    }

    const beginResult = await callRpc(
      () =>
        dependencies.rpc.begin(
          operation.operationId,
          claim.processingLeaseToken,
          claim.priorUploadLeaseToken,
        ),
      dependencies.logFailure,
      "photo_upload_handoff",
    );
    if (!beginResult) {
      return { ok: true, code: "processing" };
    }

    const beginError = rpcError(beginResult);
    if (beginError) {
      if (beginError === "photo_upload_storage_object_exists") {
        const reconciled = await reconcileAndFinalize(operation.operationId, source);
        return reconciled ?? { ok: true, code: "processing" };
      }
      if (
        beginError === "photo_processing_lease_invalid" ||
        beginError === "photo_upload_begin_already_claimed"
      ) {
        return { ok: true, code: "processing" };
      }
      if (beginError === "photo_upload_operation_expired") {
        return { ok: false, code: "operation_expired" };
      }
      if (
        beginError === "account_not_eligible" ||
        beginError === "profile_not_editable"
      ) {
        return { ok: false, code: "ineligible" };
      }
      dependencies.logFailure("photo_upload_handoff");
      return { ok: false, code: "unavailable" };
    }

    const handoff = readUploadHandoff(
      beginResult.data,
      operation.photoId,
      userId,
    );
    if (!handoff) {
      dependencies.logFailure("photo_upload_handoff_response");
      return { ok: true, code: "processing" };
    }

    let uploadResult: PhotoStorageResult;
    try {
      uploadResult = await dependencies.uploadStorageObject(
        handoff.storagePath,
        processed.buffer,
      );
    } catch {
      dependencies.logFailure("photo_storage_upload");
      return { ok: true, code: "processing" };
    }
    if (!uploadResult.ok) {
      dependencies.logFailure("photo_storage_upload");
      return { ok: true, code: "processing" };
    }

    const confirmed = await callRpc(
      () => dependencies.rpc.confirm(operation.operationId),
      dependencies.logFailure,
      "photo_storage_confirmation",
    );
    if (!confirmed || rpcError(confirmed)) {
      return { ok: true, code: "processing" };
    }

    return finalize(operation.operationId, source);
  }

  async function upload(
    access: OnboardingAccess,
    idempotencyKey: string,
    source: PhotoSource,
    processingSlot?: () => void,
  ): Promise<PhotoUploadResult> {
    if (access.status === "unauthenticated") {
      return { ok: false, code: "unauthenticated" };
    }
    if (access.status === "email-unconfirmed") {
      return { ok: false, code: "email_unconfirmed" };
    }
    if (access.status !== "authenticated") {
      return { ok: false, code: "unavailable" };
    }
    if (!UUID_PATTERN.test(idempotencyKey)) {
      return { ok: false, code: "invalid_input" };
    }

    const releaseSlot =
      processingSlot ?? dependencies.tryAcquireProcessingSlot();
    if (!releaseSlot) {
      return { ok: false, code: "unavailable" };
    }

    try {
      const reservationResult = await callRpc(
        () => dependencies.rpc.reserve(idempotencyKey),
        dependencies.logFailure,
        "photo_reservation",
      );
      if (!reservationResult || rpcError(reservationResult)) {
        return mapReservationError(rpcError(reservationResult));
      }

      const reservation = readReservation(reservationResult.data);
      if (!reservation) {
        dependencies.logFailure("photo_reservation_response");
        return { ok: false, code: "unavailable" };
      }

      if (reservation.status === "completed" || reservation.status === "confirmed") {
        return finalize(reservation.operationId, source);
      }

      if (
        reservation.status !== "reserved" &&
        reservation.status !== "uploading"
      ) {
        if (reservation.status === "expired") {
          return { ok: false, code: "operation_expired" };
        }
        if (
          reservation.status === "failed" ||
          reservation.status === "cancelled"
        ) {
          return { ok: false, code: "operation_inactive" };
        }
        return { ok: false, code: "unavailable" };
      }

      if (reservation.status === "uploading") {
        const reconciled = await reconcileAndFinalize(reservation.operationId, source);
        if (reconciled) {
          return reconciled;
        }
      }

      return processReservedOperation(reservation, access.userId, source);
    } finally {
      releaseSlot();
    }
  }

  return { upload };
}
