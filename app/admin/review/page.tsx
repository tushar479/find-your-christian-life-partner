import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { loadProfileReviewData } from "@/lib/onboarding/data";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createPhotoStorage,
  SIGNED_PREVIEW_TTL_SECONDS,
} from "@/lib/photos/storage";
import { getAdminAccess } from "@/lib/admin/access";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  type AdminProfileDetails,
  type AdminReviewPhoto,
  type ApprovedMemberPhotoReview,
} from "./review-state";
import {
  AdminProfileReviewCard,
  ApprovedMemberPhotoCard,
} from "./_components/review-controls";

const MAX_PROFILES = 25;
const MAX_PENDING_PHOTOS = 100;
const MAX_REVIEW_PHOTOS = MAX_PROFILES * 5 + MAX_PENDING_PHOTOS;

type ProfileRow = {
  user_id: string;
  display_first_name: string | null;
  profile_status: string;
  submitted_at: string | null;
};

type PhotoRow = {
  id: string;
  user_id: string;
  storage_path: string;
  display_order: number;
  is_primary: boolean;
  review_status: string;
  rejection_reason_to_member: string | null;
  framing_status?: string;
  manual_review_requested?: boolean;
};

function isProfileRow(value: unknown): value is ProfileRow {
  if (!value || typeof value !== "object") {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.user_id === "string" &&
    (typeof row.display_first_name === "string" ||
      row.display_first_name === null) &&
    typeof row.profile_status === "string" &&
    (typeof row.submitted_at === "string" || row.submitted_at === null)
  );
}

function isPhotoRow(value: unknown): value is PhotoRow {
  if (!value || typeof value !== "object") {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.user_id === "string" &&
    typeof row.storage_path === "string" &&
    typeof row.display_order === "number" &&
    typeof row.is_primary === "boolean" &&
    typeof row.review_status === "string" &&
    (typeof row.rejection_reason_to_member === "string" ||
      row.rejection_reason_to_member === null) &&
    (typeof row.framing_status === "string" ||
      row.framing_status === undefined) &&
    (typeof row.manual_review_requested === "boolean" ||
      row.manual_review_requested === undefined)
  );
}

function logQueueFailure(lookup: string, code?: string) {
  console.error("Administrator review queue lookup failed.", {
    lookup,
    code:
      code && /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(code.toUpperCase())
        ? code.toUpperCase()
        : "unknown",
  });
}

async function loadAdminReviewQueue(
  supabase: Parameters<typeof loadProfileReviewData>[0],
): Promise<
  | {
      ok: true;
      profiles: AdminProfileDetails[];
      approvedMemberPhotos: ApprovedMemberPhotoReview[];
    }
  | { ok: false }
> {
  const [profilesResult, pendingPhotosResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id,display_first_name,profile_status,submitted_at")
      .eq("profile_status", "under_review")
      .order("submitted_at", { ascending: true })
      .limit(MAX_PROFILES),
    supabase
      .from("photos")
      .select(
        "id,user_id,storage_path,display_order,is_primary,review_status,rejection_reason_to_member,framing_status,manual_review_requested",
      )
      .eq("review_status", "pending")
      .is("removed_at", null)
      .order("created_at", { ascending: true })
      .limit(MAX_PENDING_PHOTOS),
  ]);

  if (profilesResult.error || pendingPhotosResult.error) {
    if (profilesResult.error) {
      logQueueFailure("under_review_profiles", profilesResult.error.code);
    }
    if (pendingPhotosResult.error) {
      logQueueFailure("pending_photos", pendingPhotosResult.error.code);
    }
    return { ok: false };
  }

  const underReviewRows = profilesResult.data ?? [];
  const pendingPhotoRows = pendingPhotosResult.data ?? [];
  if (
    !underReviewRows.every(isProfileRow) ||
    !pendingPhotoRows.every(isPhotoRow)
  ) {
    logQueueFailure("invalid_queue_result");
    return { ok: false };
  }

  const underReviewIds = new Set(
    underReviewRows.map((profile) => profile.user_id),
  );
  const pendingPhotoOwnerIds = Array.from(
    new Set(pendingPhotoRows.map((photo) => photo.user_id)),
  ).filter((userId) => !underReviewIds.has(userId));
  const approvedProfilesResult = pendingPhotoOwnerIds.length
    ? await supabase
        .from("profiles")
        .select("user_id,display_first_name,profile_status,submitted_at")
        .in("user_id", pendingPhotoOwnerIds)
        .eq("profile_status", "approved")
    : { data: [], error: null };

  if (approvedProfilesResult.error) {
    logQueueFailure(
      "approved_photo_profiles",
      approvedProfilesResult.error.code,
    );
    return { ok: false };
  }

  const approvedProfileRows = approvedProfilesResult.data ?? [];
  if (!approvedProfileRows.every(isProfileRow)) {
    logQueueFailure("invalid_approved_profile_result");
    return { ok: false };
  }

  const approvedProfileById = new Map(
    approvedProfileRows.map((profile) => [profile.user_id, profile]),
  );
  const approvedPendingPhotos = pendingPhotoRows.filter((photo) =>
    approvedProfileById.has(photo.user_id),
  );
  const photosByUserId = new Map<string, PhotoRow[]>();
  const underReviewPhotoResult = underReviewRows.length
    ? await supabase
        .from("photos")
        .select(
          "id,user_id,storage_path,display_order,is_primary,review_status,rejection_reason_to_member,framing_status,manual_review_requested",
        )
        .in(
          "user_id",
          underReviewRows.map((profile) => profile.user_id),
        )
        .is("removed_at", null)
        .order("display_order", { ascending: true })
        .limit(MAX_PROFILES * 5)
    : { data: [], error: null };

  if (underReviewPhotoResult.error) {
    logQueueFailure("under_review_photos", underReviewPhotoResult.error.code);
    return { ok: false };
  }

  const underReviewPhotos = underReviewPhotoResult.data ?? [];
  if (!underReviewPhotos.every(isPhotoRow)) {
    logQueueFailure("invalid_under_review_photo_result");
    return { ok: false };
  }

  for (const photo of [...underReviewPhotos, ...approvedPendingPhotos]) {
    const existing = photosByUserId.get(photo.user_id) ?? [];
    existing.push(photo);
    photosByUserId.set(photo.user_id, existing);
  }

  const admin = createAdminClient();
  if (!admin.ok) {
    logQueueFailure("photo_preview_service");
    return { ok: false };
  }
  const storage = createPhotoStorage(admin.client.storage);
  const photoIds = new Set<string>();
  const signPreview = async (photo: PhotoRow): Promise<AdminReviewPhoto> => {
    if (photoIds.has(photo.id)) {
      return {
        id: photo.id,
        displayOrder: photo.display_order,
        isPrimary: photo.is_primary,
        reviewStatus: photo.review_status,
        rejectionReason: photo.rejection_reason_to_member,
        previewUrl: null,
        framingStatus: photo.framing_status,
        manualReviewRequested: photo.manual_review_requested,
      };
    }
    photoIds.add(photo.id);
    const expectedPath = `${photo.user_id}/${photo.id}.webp`;
    if (photo.storage_path !== expectedPath) {
      return {
        id: photo.id,
        displayOrder: photo.display_order,
        isPrimary: photo.is_primary,
        reviewStatus: photo.review_status,
        rejectionReason: photo.rejection_reason_to_member,
        previewUrl: null,
        framingStatus: photo.framing_status,
        manualReviewRequested: photo.manual_review_requested,
      };
    }
    const preview = await storage.createSignedPreview(expectedPath);
    if (!preview.ok) {
      console.error("Administrator photo preview signing failed.", {
        category: preview.category,
      });
    }
    return {
      id: photo.id,
      displayOrder: photo.display_order,
      isPrimary: photo.is_primary,
      reviewStatus: photo.review_status,
      rejectionReason: photo.rejection_reason_to_member,
      previewUrl: preview.ok ? preview.signedUrl : null,
      framingStatus: photo.framing_status,
      manualReviewRequested: photo.manual_review_requested,
    };
  };

  const profileDetails = await Promise.all(
    underReviewRows.map(async (profile) => {
      const details = await loadProfileReviewData(supabase, profile.user_id);
      if (!details.ok) {
        return null;
      }
      return {
        userId: profile.user_id,
        displayName: profile.display_first_name,
        submittedAt: profile.submitted_at,
        data: details.values,
        photos: await Promise.all(
          (photosByUserId.get(profile.user_id) ?? []).map(signPreview),
        ),
      } satisfies AdminProfileDetails;
    }),
  );
  const validProfileDetails = profileDetails.filter(
    (
      profile,
    ): profile is NonNullable<(typeof profileDetails)[number]> =>
      profile !== null,
  );
  if (validProfileDetails.length !== underReviewRows.length) {
    return { ok: false };
  }

  const approvedMemberPhotos = await Promise.all(
    approvedPendingPhotos.map(async (photo) => {
      const profile = approvedProfileById.get(photo.user_id);
      if (!profile) {
        return null;
      }
      return {
        userId: profile.user_id,
        displayName: profile.display_first_name,
        photo: await signPreview(photo),
      } satisfies ApprovedMemberPhotoReview;
    }),
  );
  const validApprovedMemberPhotos = approvedMemberPhotos.filter(
    (entry): entry is ApprovedMemberPhotoReview => entry !== null,
  );
  if (validApprovedMemberPhotos.length !== approvedMemberPhotos.length) {
    return { ok: false };
  }
  if (
    validProfileDetails.reduce(
      (photoCount, profile) => photoCount + profile.photos.length,
      0,
    ) +
      validApprovedMemberPhotos.length >
    MAX_REVIEW_PHOTOS
  ) {
    return { ok: false };
  }

  return {
    ok: true,
    profiles: validProfileDetails,
    approvedMemberPhotos: validApprovedMemberPhotos,
  };
}

export default function AdminReviewPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          <p role="status">
            Checking administrator access and loading the review queue...
          </p>
        </main>
      }
    >
      <AdminReviewContent />
    </Suspense>
  );
}

async function AdminReviewContent() {
  await connection();
  const access = await getAdminAccess();
  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status === "forbidden") {
    notFound();
  }
  if (access.status !== "authorized") {
    return (
      <OnboardingDataMessage
        message="Administrator access could not be verified. Refresh the page to try again."
        retryHref="/admin/review"
        title="Review queue temporarily unavailable"
      />
    );
  }

  const queue = await loadAdminReviewQueue(access.supabase);
  if (!queue.ok) {
    return (
      <OnboardingDataMessage
        message="The review queue could not be loaded. Refresh the page to try again."
        retryHref="/admin/review"
        title="Review queue temporarily unavailable"
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
          Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
          Profile review queue
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Profile approval leaves the account pending. Membership activation
          remains controlled by verified payment processing.
        </p>
        <p className="mt-2 text-xs text-slate-600">
          The queue is bounded to {MAX_PROFILES} profiles and{" "}
          {MAX_PENDING_PHOTOS} pending photos per refresh. Signed previews
          expire after {SIGNED_PREVIEW_TTL_SECONDS} seconds.
        </p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
          href="/admin/pricing"
        >
          Membership pricing
        </Link>
        <Link
          className="ml-3 mt-4 inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
          href="/admin/reports"
        >
          Member safety reports
        </Link>
      </header>

      <section aria-labelledby="submitted-profiles-heading" className="space-y-5">
        <h2
          className="text-2xl font-semibold text-[#18314f]"
          id="submitted-profiles-heading"
        >
          Profiles awaiting review
        </h2>
        {queue.profiles.length ? (
          queue.profiles.map((profile) => (
            <AdminProfileReviewCard key={profile.userId} profile={profile} />
          ))
        ) : (
          <p className="rounded-xl border border-[#e8e4dc] bg-white p-5 text-sm text-slate-700">
            No profiles are currently awaiting review.
          </p>
        )}
      </section>

      <section aria-labelledby="member-photo-updates-heading" className="space-y-4">
        <h2
          className="text-2xl font-semibold text-[#18314f]"
          id="member-photo-updates-heading"
        >
          Approved-member photo updates
        </h2>
        <p className="text-sm text-slate-700">
          Current approved photos stay active while replacement photos are
          pending. A new photo does not change profile or account status.
        </p>
        {queue.approvedMemberPhotos.length ? (
          queue.approvedMemberPhotos.map((entry) => (
            <ApprovedMemberPhotoCard
              entry={entry}
              key={entry.photo.id}
            />
          ))
        ) : (
          <p className="rounded-xl border border-[#e8e4dc] bg-white p-5 text-sm text-slate-700">
            No approved-member photos are awaiting review.
          </p>
        )}
      </section>
    </main>
  );
}
