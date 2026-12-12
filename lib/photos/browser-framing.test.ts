import assert from "node:assert/strict";
import test from "node:test";
import {
  createPoseLandmarkerWithFallback,
  runPoseAnalysis,
} from "./browser-framing";

function bitmap(closed: { value: boolean }): ImageBitmap {
  return {
    close() {
      closed.value = true;
    },
  } as unknown as ImageBitmap;
}

function landmarker(closed: { value: boolean }) {
  return {
    detect() {
      return { landmarks: [] };
    },
    close() {
      closed.value = true;
    },
  };
}

test("uses GPU when initialization succeeds", async () => {
  const delegates: string[] = [];
  const result = await createPoseLandmarkerWithFallback(async (delegate) => {
    delegates.push(delegate);
    return "ready";
  });

  assert.equal(result, "ready");
  assert.deepEqual(delegates, ["GPU"]);
});

test("retries initialization with CPU after GPU failure", async () => {
  const delegates: string[] = [];
  const result = await createPoseLandmarkerWithFallback(async (delegate) => {
    delegates.push(delegate);
    if (delegate === "GPU") {
      throw new Error("GPU unavailable");
    }
    return "CPU ready";
  });

  assert.equal(result, "CPU ready");
  assert.deepEqual(delegates, ["GPU", "CPU"]);
});

test("closes detector and bitmap after successful CPU fallback analysis", async () => {
  const delegates: string[] = [];
  const detectorClosed = { value: false };
  const imageClosed = { value: false };
  const result = await runPoseAnalysis(
    bitmap(imageClosed),
    async (delegate) => {
      delegates.push(delegate);
      if (delegate === "GPU") {
        throw new Error("GPU unavailable");
      }
      return landmarker(detectorClosed);
    },
    () => "likely_full_body",
  );

  assert.equal(result, "likely_full_body");
  assert.deepEqual(delegates, ["GPU", "CPU"]);
  assert.equal(detectorClosed.value, true);
  assert.equal(imageClosed.value, true);
});

test("surfaces both initialization failures and releases the image bitmap", async () => {
  const delegates: string[] = [];
  const gpuError = new Error("GPU unavailable");
  const cpuError = new Error("CPU unavailable");
  const imageClosed = { value: false };

  await assert.rejects(
    runPoseAnalysis(
      bitmap(imageClosed),
      async (delegate) => {
        delegates.push(delegate);
        throw delegate === "GPU" ? gpuError : cpuError;
      },
      () => "uncertain",
    ),
    (error: unknown) =>
      error instanceof AggregateError &&
      error.errors[0] === gpuError &&
      error.errors[1] === cpuError,
  );

  assert.deepEqual(delegates, ["GPU", "CPU"]);
  assert.equal(imageClosed.value, true);
});

test("closes detector and bitmap when classification fails", async () => {
  const detectorClosed = { value: false };
  const imageClosed = { value: false };
  const error = new Error("classification failed");

  await assert.rejects(
    runPoseAnalysis(
      bitmap(imageClosed),
      async () => landmarker(detectorClosed),
      () => {
        throw error;
      },
    ),
    error,
  );

  assert.equal(detectorClosed.value, true);
  assert.equal(imageClosed.value, true);
});
