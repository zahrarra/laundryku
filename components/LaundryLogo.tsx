"use client";

import { useEffect, useState } from "react";

export default function LaundryLogo({
  src,
  alt,
  size = 40,
  iconSize,
  className = "",
}: {
  src?: string | null;
  alt: string;
  size?: number;
  iconSize?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const cleanSrc = (src || "").trim();

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  const showImg = Boolean(cleanSrc) && !failed;
  const computedIconSize = iconSize ?? Math.max(16, Math.round(size * 0.54));

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        background: showImg ? "#ffffff" : "var(--st-primary, #0f3d82)",
        color: showImg ? "var(--st-primary, #0f3d82)" : "#ffffff",
        border: showImg ? "1px solid var(--st-outline-variant, #e2e8f0)" : "0",
        padding: 0,
      }}
    >
      {showImg ? (
        <img
          src={cleanSrc}
          alt={alt}
          onError={() => setFailed(true)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center",
            display: "block",
          }}
        />
      ) : (
        <span
          className="material-symbols-outlined"
          style={{ fontSize: computedIconSize }}
          aria-hidden="true"
        >
          local_laundry_service
        </span>
      )}
    </div>
  );
}
