"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type SecurePhotoPreviewProps = {
  endpoint: string | null;
  alt: string;
  sizes?: string;
};

export default function SecurePhotoPreview({
  endpoint,
  alt,
  sizes = "(max-width: 767px) 100vw, 320px",
}: SecurePhotoPreviewProps) {
  const [preview, setPreview] = useState<{
    endpoint: string;
    retryCount: number;
    status: "ready" | "unavailable";
    url?: string;
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!endpoint) {
      return;
    }

    let active = true;
    void fetch(endpoint, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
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

        const signedUrl = new URL(payload.url);
        if (signedUrl.protocol !== "https:" && signedUrl.protocol !== "http:") {
          throw new Error("preview_unavailable");
        }
        return signedUrl.href;
      })
      .then((signedUrl) => {
        if (active) {
          setPreview({
            endpoint,
            retryCount,
            status: "ready",
            url: signedUrl,
          });
        }
      })
      .catch(() => {
        if (active) {
          setPreview({ endpoint, retryCount, status: "unavailable" });
        }
      });

    return () => {
      active = false;
    };
  }, [endpoint, retryCount]);

  const currentPreview =
    preview?.endpoint === endpoint && preview.retryCount === retryCount
      ? preview
      : null;
  const url =
    currentPreview?.status === "ready" ? currentPreview.url ?? null : null;

  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#f1eee7]">
      {url ? (
        <Image
          alt={alt}
          className="object-cover"
          fill
          onError={() => {
            if (endpoint) {
              setPreview({
                endpoint,
                retryCount,
                status: "unavailable",
              });
            }
          }}
          sizes={sizes}
          src={url}
          unoptimized
        />
      ) : (
        <div
          className="flex h-full items-center justify-center p-4 text-center text-sm text-slate-600"
          role="status"
        >
          {!endpoint
            ? "No approved photo."
            : currentPreview?.status !== "unavailable"
              ? "Loading private photo preview..."
              : "Private photo preview unavailable."}
        </div>
      )}
      {endpoint && currentPreview?.status === "unavailable" && (
        <button
          className="absolute bottom-3 right-3 min-h-10 rounded-lg border border-[#d8d2c7] bg-white/95 px-3 py-2 text-sm font-semibold text-[#18314f]"
          onClick={() => setRetryCount((current) => current + 1)}
          type="button"
        >
          Retry preview
        </button>
      )}
    </div>
  );
}
