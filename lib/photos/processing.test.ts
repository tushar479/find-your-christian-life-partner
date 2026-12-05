import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import {
  PhotoProcessingError,
  validatePhotoSource,
} from "./validation";
import { processProfilePhoto } from "./processing";

type SupportedFixtureFormat = "jpeg" | "png" | "webp";

const MIME_TYPES: Record<SupportedFixtureFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

async function makeImage(
  format: SupportedFixtureFormat,
  width = 600,
  height = 500,
): Promise<Buffer> {
  const image = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 30, g: 100, b: 180, alpha: 1 },
    },
  });

  if (format === "jpeg") {
    return image.jpeg().toBuffer();
  }
  if (format === "png") {
    return image.png().toBuffer();
  }
  return image.webp().toBuffer();
}

async function assertPhotoError(
  promise: Promise<unknown>,
  category: PhotoProcessingError["category"],
): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof PhotoProcessingError);
    assert.equal(error.category, category);
    assert.equal(error.message, "Photo processing failed.");
    return true;
  });
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBytes, data]);
  let crc = 0xffffffff;
  for (const byte of crcInput) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
    }
  }

  const chunk = Buffer.alloc(data.byteLength + 12);
  chunk.writeUInt32BE(data.byteLength, 0);
  typeBytes.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, data.byteLength + 8);
  return chunk;
}

function makeAnimatedPng(staticPng: Buffer): Buffer {
  const chunks: Array<{ type: string; data: Buffer; encoded: Buffer }> = [];
  let offset = 8;
  while (offset + 12 <= staticPng.byteLength) {
    const dataLength = staticPng.readUInt32BE(offset);
    const chunkEnd = offset + dataLength + 12;
    if (chunkEnd > staticPng.byteLength) {
      throw new Error("Generated PNG fixture is malformed.");
    }
    chunks.push({
      type: staticPng.toString("ascii", offset + 4, offset + 8),
      data: staticPng.subarray(offset + 8, offset + 8 + dataLength),
      encoded: staticPng.subarray(offset, chunkEnd),
    });
    offset = chunkEnd;
  }

  const header = chunks.find((chunk) => chunk.type === "IHDR");
  const imageData = Buffer.concat(
    chunks
      .filter((chunk) => chunk.type === "IDAT")
      .map((chunk) => chunk.data),
  );
  const end = chunks.find((chunk) => chunk.type === "IEND");
  assert.ok(header);
  assert.ok(end);

  const width = header.data.readUInt32BE(0);
  const height = header.data.readUInt32BE(4);
  const animationControl = Buffer.alloc(8);
  animationControl.writeUInt32BE(2, 0);
  animationControl.writeUInt32BE(0, 4);

  const frameControl = (sequence: number): Buffer => {
    const data = Buffer.alloc(26);
    data.writeUInt32BE(sequence, 0);
    data.writeUInt32BE(width, 4);
    data.writeUInt32BE(height, 8);
    data.writeUInt16BE(1, 20);
    data.writeUInt16BE(10, 22);
    return pngChunk("fcTL", data);
  };
  const frameData = Buffer.alloc(imageData.byteLength + 4);
  frameData.writeUInt32BE(2, 0);
  imageData.copy(frameData, 4);

  return Buffer.concat([
    PNG_SIGNATURE,
    header.encoded,
    pngChunk("acTL", animationControl),
    frameControl(0),
    pngChunk("IDAT", imageData),
    frameControl(1),
    pngChunk("fdAT", frameData),
    end.encoded,
  ]);
}

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`processes valid ${format.toUpperCase()} into WebP`, async () => {
    const result = await processProfilePhoto({
      buffer: await makeImage(format),
      mimeType: MIME_TYPES[format],
    });

    assert.equal(result.mimeType, "image/webp");
    assert.equal(result.byteLength, result.buffer.byteLength);
    assert.ok(result.byteLength <= 1_000_000);
    assert.deepEqual(
      (await sharp(result.buffer).metadata()).format,
      "webp",
    );
  });
}

test("rejects unsupported formats and MIME mismatches", async () => {
  const gif = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
    "base64",
  );
  await assertPhotoError(
    validatePhotoSource({ buffer: gif, mimeType: "image/gif" }),
    "unsupported_format",
  );
  await assertPhotoError(
    validatePhotoSource({
      buffer: await makeImage("png"),
      mimeType: "image/jpeg",
    }),
    "unsupported_format",
  );
});

test("rejects empty, oversized, and malformed sources safely", async () => {
  await assertPhotoError(
    processProfilePhoto({ buffer: Buffer.alloc(0) }),
    "empty_file",
  );
  await assertPhotoError(
    processProfilePhoto({ buffer: Buffer.alloc(10_000_001) }),
    "file_too_large",
  );

  const validJpeg = await makeImage("jpeg");
  await assertPhotoError(
    processProfilePhoto({ buffer: validJpeg.subarray(0, 24), mimeType: "image/jpeg" }),
    "invalid_image",
  );
});

test("accepts a source exactly at the 10,000,000-byte limit", async () => {
  const image = await makeImage("jpeg", 400, 400);
  const exactLimitSource = Buffer.concat([
    image,
    Buffer.alloc(10_000_000 - image.byteLength),
  ]);
  assert.equal(exactLimitSource.byteLength, 10_000_000);

  const validated = await validatePhotoSource({
    buffer: exactLimitSource,
    mimeType: "image/jpeg",
  });
  assert.equal(validated.format, "jpeg");
  assert.equal(validated.width, 400);
  assert.equal(validated.height, 400);
});

test("rejects source dimensions below 400 by 400", async () => {
  await assertPhotoError(
    validatePhotoSource({
      buffer: await makeImage("jpeg", 399, 600),
      mimeType: "image/jpeg",
    }),
    "image_too_small",
  );
});

test("rejects images exceeding the decoded-pixel limit", async () => {
  const oversized = await sharp({
    create: {
      width: 4_500,
      height: 4_500,
      channels: 3,
      background: { r: 1, g: 2, b: 3 },
    },
  })
    .png()
    .toBuffer();

  await assertPhotoError(
    validatePhotoSource({ buffer: oversized, mimeType: "image/png" }),
    "image_too_large_to_decode",
  );
});

test("applies EXIF orientation before resizing", async () => {
  const rotatedJpeg = await sharp({
    create: {
      width: 600,
      height: 400,
      channels: 3,
      background: { r: 80, g: 120, b: 160 },
    },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

  const result = await processProfilePhoto({
    buffer: rotatedJpeg,
    mimeType: "image/jpeg",
  });

  assert.equal(result.width, 400);
  assert.equal(result.height, 600);
});

test("strips EXIF, GPS, and other source metadata", async () => {
  const metadataImage = await sharp({
    create: {
      width: 600,
      height: 500,
      channels: 3,
      background: { r: 80, g: 120, b: 160 },
    },
  })
    .jpeg()
    .withExif({
      IFD0: { Make: "Synthetic camera" },
      IFD3: { GPSLatitude: "1,2,3", GPSLongitude: "4,5,6" },
    })
    .toBuffer();
  const sourceExif = (await sharp(metadataImage).metadata()).exif;
  assert.ok(sourceExif);
  assert.notEqual(sourceExif.indexOf(Buffer.from([0x25, 0x88])), -1);

  const result = await processProfilePhoto({
    buffer: metadataImage,
    mimeType: "image/jpeg",
  });
  const outputMetadata = await sharp(result.buffer).metadata();

  assert.equal(outputMetadata.exif, undefined);
  assert.equal(outputMetadata.iptc, undefined);
  assert.equal(outputMetadata.xmp, undefined);
  assert.equal(outputMetadata.icc, undefined);
});

test("flattens transparent inputs onto white", async () => {
  const transparentPng = await sharp({
    create: {
      width: 500,
      height: 500,
      channels: 4,
      background: { r: 220, g: 30, b: 50, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  const result = await processProfilePhoto({
    buffer: transparentPng,
    mimeType: "image/png",
  });
  const { data, info } = await sharp(result.buffer)
    .raw()
    .toBuffer({ resolveWithObject: true });

  assert.equal(info.channels, 3);
  assert.deepEqual([...data.subarray(0, 3)], [255, 255, 255]);
});

test("keeps the longest edge at or below 1600 pixels", async () => {
  const result = await processProfilePhoto({
    buffer: await makeImage("jpeg", 2_000, 1_000),
    mimeType: "image/jpeg",
  });

  assert.equal(result.width, 1_600);
  assert.equal(result.height, 800);
  assert.ok(Math.max(result.width, result.height) <= 1_600);
});

test("retries quality and dimensions until the output target is met", async () => {
  const width = 1_600;
  const height = 1_600;
  const pixels = randomBytes(width * height * 3);
  const noisyJpeg = await sharp(pixels, {
    raw: { width, height, channels: 3 },
  })
    .jpeg({ quality: 100, chromaSubsampling: "4:4:4" })
    .toBuffer();
  assert.ok(noisyJpeg.byteLength <= 10_000_000);

  const result = await processProfilePhoto({
    buffer: noisyJpeg,
    mimeType: "image/jpeg",
  });

  assert.ok(result.byteLength <= 1_000_000);
  assert.ok(Math.max(result.width, result.height) < 1_600);
});

test("returns compression_failed after exhausting retries", async (t) => {
  const source = await makeImage("jpeg", 1_600, 1_600);
  const sharpPrototype = Object.getPrototypeOf(sharp(source));
  const oversizedOutput = Buffer.alloc(1_000_001);
  const encoderMock = t.mock.method(
    sharpPrototype,
    "toBuffer",
    async () => oversizedOutput,
  );

  await assertPhotoError(
    processProfilePhoto({ buffer: source, mimeType: "image/jpeg" }),
    "compression_failed",
  );
  assert.equal(encoderMock.mock.callCount(), 27);
});

test("rejects animated WebP", async () => {
  const width = 400;
  const pageHeight = 400;
  const height = pageHeight * 2;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const color = y < pageHeight ? [20, 80, 140, 255] : [140, 80, 20, 255];
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      pixels.set(color, offset);
    }
  }
  const animatedWebp = await sharp(pixels, {
    raw: { width, height, channels: 4, pageHeight },
    animated: true,
  })
    .webp({ delay: [100, 100], loop: 0 })
    .toBuffer();

  const metadata = await sharp(animatedWebp).metadata();
  assert.ok((metadata.pages ?? 1) > 1);
  await assertPhotoError(
    validatePhotoSource({ buffer: animatedWebp, mimeType: "image/webp" }),
    "animated_image",
  );
});

test("rejects animated PNG", async () => {
  const animatedPng = makeAnimatedPng(await makeImage("png", 500, 500));

  await assertPhotoError(
    validatePhotoSource({ buffer: animatedPng, mimeType: "image/png" }),
    "animated_image",
  );
});
