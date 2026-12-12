import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyPhotoFraming,
  type FramingLandmark,
  type FramingPoseResult,
} from "./framing";

function pose(overrides: Partial<Record<number, FramingLandmark>> = {}): FramingPoseResult {
  const landmarks: FramingLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.9,
  }));
  landmarks[0] = { x: 0.5, y: 0.12, visibility: 0.9 };
  landmarks[11] = { x: 0.38, y: 0.28, visibility: 0.9 };
  landmarks[12] = { x: 0.62, y: 0.28, visibility: 0.9 };
  landmarks[23] = { x: 0.42, y: 0.58, visibility: 0.9 };
  landmarks[24] = { x: 0.58, y: 0.58, visibility: 0.9 };
  landmarks[27] = { x: 0.43, y: 0.9, visibility: 0.9 };
  landmarks[28] = { x: 0.57, y: 0.9, visibility: 0.9 };
  for (const [index, landmark] of Object.entries(overrides)) {
    if (landmark) {
      landmarks[Number(index)] = landmark;
    }
  }
  return [landmarks];
}

test("classifies a clear full-body pose", () => {
  assert.equal(classifyPhotoFraming(pose()), "likely_full_body");
});

test("classifies a cropped upper-body pose", () => {
  const cropped = pose();
  cropped[0][27] = { x: 0.43, y: 0.55, visibility: 0.1 };
  cropped[0][28] = { x: 0.57, y: 0.55, visibility: 0.1 };
  assert.equal(classifyPhotoFraming(cropped), "likely_cropped");
});

test("classifies a close-up portrait as cropped", () => {
  const closeUp = pose({
    0: { x: 0.5, y: 0.3, visibility: 0.9 },
    11: { x: 0.35, y: 0.68, visibility: 0.9 },
    12: { x: 0.65, y: 0.68, visibility: 0.9 },
  });
  closeUp[0][27] = { x: 0.43, y: 0.55, visibility: 0.1 };
  closeUp[0][28] = { x: 0.57, y: 0.55, visibility: 0.1 };
  assert.equal(classifyPhotoFraming(closeUp), "likely_cropped");
});

test("classifies no person and multiple people conservatively", () => {
  assert.equal(classifyPhotoFraming([]), "no_person");
  assert.equal(classifyPhotoFraming([pose()[0], pose()[0]]), "uncertain");
});

test("classifies seated or alternative poses as uncertain", () => {
  const seated = pose({
    27: { x: 0.43, y: 0.65, visibility: 0.9 },
    28: { x: 0.57, y: 0.65, visibility: 0.9 },
  });
  assert.equal(classifyPhotoFraming(seated), "uncertain");
});

test("classifies detection failure as uncertain", () => {
  assert.equal(classifyPhotoFraming([[]]), "uncertain");
});
