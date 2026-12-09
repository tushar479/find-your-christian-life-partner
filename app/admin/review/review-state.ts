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
};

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
