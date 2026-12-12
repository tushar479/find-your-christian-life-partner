export type PhotoFramingStatus =
  | "likely_full_body"
  | "likely_cropped"
  | "uncertain"
  | "no_person"
  | "manual_review_required";

export type FramingLandmark = {
  x: number;
  y: number;
  visibility?: number;
};

export type FramingPoseResult = FramingLandmark[][];

function visibility(landmark: FramingLandmark | undefined): number {
  return typeof landmark?.visibility === "number"
    ? landmark.visibility
    : 1;
}

function averageVisibility(
  landmarks: FramingLandmark[],
  indices: number[],
): number {
  const values = indices
    .map((index) => landmarks[index])
    .filter((landmark): landmark is FramingLandmark => Boolean(landmark))
    .map(visibility);
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function classifyPhotoFraming(
  poses: FramingPoseResult,
): PhotoFramingStatus {
  if (poses.length === 0) {
    return "no_person";
  }
  if (poses.length > 1) {
    return "uncertain";
  }

  const landmarks = poses[0];
  if (!Array.isArray(landmarks) || landmarks.length < 33) {
    return "uncertain";
  }

  const nose = landmarks[0];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  const leftAnkle = landmarks[27];
  const rightAnkle = landmarks[28];

  const faceVisible =
    Boolean(nose) &&
    visibility(nose) >= 0.55 &&
    nose.y >= 0.02 &&
    nose.y <= 0.55;
  const shoulderVisible =
    averageVisibility(landmarks, [11, 12]) >= 0.55 &&
    Boolean(leftShoulder) &&
    Boolean(rightShoulder);
  const torsoVisible =
    shoulderVisible &&
    averageVisibility(landmarks, [23, 24]) >= 0.45 &&
    Boolean(leftHip) &&
    Boolean(rightHip);
  const lowerVisible =
    torsoVisible &&
    averageVisibility(landmarks, [27, 28]) >= 0.45 &&
    Boolean(leftAnkle) &&
    Boolean(rightAnkle);

  if (!faceVisible && !shoulderVisible) {
    return "uncertain";
  }

  if (!faceVisible || !torsoVisible || !lowerVisible) {
    return "likely_cropped";
  }

  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const ankleY = (leftAnkle.y + rightAnkle.y) / 2;

  const headAndShouldersVisible =
    nose.y <= 0.38 &&
    shoulderY >= nose.y &&
    shoulderY <= 0.72;
  const standingFrame =
    hipY >= shoulderY &&
    hipY <= 0.84 &&
    ankleY >= 0.72 &&
    ankleY <= 0.99 &&
    ankleY - nose.y >= 0.55;
  const feetNotClearlyOutside =
    Math.min(leftAnkle.y, rightAnkle.y) <= 0.995 &&
    Math.max(leftAnkle.y, rightAnkle.y) >= 0.72;

  if (headAndShouldersVisible && standingFrame && feetNotClearlyOutside) {
    return "likely_full_body";
  }

  return "uncertain";
}
