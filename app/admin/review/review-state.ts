import type { ProfileReviewData } from "@/lib/onboarding/data";

export type AdminReviewActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const INITIAL_ADMIN_REVIEW_ACTION_STATE: AdminReviewActionState = {
  status: "idle",
  message: "",
};

export type AdminReviewPhoto = {
  id: string;
  displayOrder: number;
  isPrimary: boolean;
  reviewStatus: string;
  rejectionReason: string | null;
  previewUrl: string | null;
  framingStatus?: string;
  manualReviewRequested?: boolean;
};

export function photoFramingReviewLabel(
  framingStatus: string | undefined,
  manualReviewRequested: boolean | undefined,
): string {
  if (manualReviewRequested) {
    return "Manual review requested";
  }
  switch (framingStatus) {
    case "likely_full_body":
      return "Likely full-body";
    case "likely_cropped":
      return "Likely cropped";
    case "uncertain":
      return "Uncertain";
    case "no_person":
      return "No person detected";
    default:
      return "Not assessed";
  }
}

export type AdminProfileDetails = {
  userId: string;
  displayName: string | null;
  submittedAt: string | null;
  data: ProfileReviewData | null;
  photos: AdminReviewPhoto[];
};

export type ApprovedMemberPhotoReview = {
  userId: string;
  displayName: string | null;
  photo: AdminReviewPhoto;
};
