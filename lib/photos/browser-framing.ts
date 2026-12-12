import type { PhotoFramingStatus } from "./framing";

type PoseDelegate = "GPU" | "CPU";
type PoseLandmarkerInstance = {
  detect(image: ImageBitmap): {
    landmarks?: Array<
      Array<{ x: number; y: number; visibility?: number }>
    >;
  };
  close(): void;
};

export async function createPoseLandmarkerWithFallback<T>(
  create: (delegate: PoseDelegate) => Promise<T>,
): Promise<T> {
  try {
    return await create("GPU");
  } catch (gpuError) {
    try {
      return await create("CPU");
    } catch (cpuError) {
      throw new AggregateError(
        [gpuError, cpuError],
        "Pose Landmarker initialization failed using GPU and CPU.",
      );
    }
  }
}

export async function runPoseAnalysis(
  imageBitmap: ImageBitmap,
  createLandmarker: (delegate: PoseDelegate) => Promise<PoseLandmarkerInstance>,
  classify: (
    poses: Array<Array<{ x: number; y: number; visibility?: number }>>,
  ) => PhotoFramingStatus,
): Promise<PhotoFramingStatus> {
  let landmarker: PoseLandmarkerInstance | null = null;
  try {
    landmarker = await createPoseLandmarkerWithFallback(createLandmarker);
    const result = landmarker.detect(imageBitmap);
    const poses = (result.landmarks ?? []).map((pose) =>
      pose.map((landmark) => ({
        x: landmark.x,
        y: landmark.y,
        visibility: landmark.visibility,
      })),
    );
    return classify(poses);
  } finally {
    landmarker?.close();
    imageBitmap.close();
  }
}

export async function analyzePhotoFraming(
  file: File,
): Promise<PhotoFramingStatus> {
  const [{ FilesetResolver, PoseLandmarker }, { classifyPhotoFraming }] =
    await Promise.all([
      import("@mediapipe/tasks-vision"),
      import("./framing"),
    ]);
  const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const imageBitmap = await createImageBitmap(file);

  return runPoseAnalysis(
    imageBitmap,
    (delegate) =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/models/pose_landmarker_lite.task",
          delegate,
        },
        runningMode: "IMAGE",
        numPoses: 3,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
    classifyPhotoFraming,
  );
}
