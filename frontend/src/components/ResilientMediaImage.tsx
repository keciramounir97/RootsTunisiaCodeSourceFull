import { useEffect, useMemo, useRef, useState } from "react";
import { galleryImageFallbackCandidates } from "../utils/gallerySocial";

type GalleryLike = {
  id?: string | number | null;
  image_path?: string | null;
  imagePath?: string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  url?: string | null;
  file_path?: string | null;
};

type Props = {
  src: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  item?: GalleryLike | null;
  fallbackSrc?: string;
  onExhausted?: () => void;
};

/**
 * Tries primary src, then path/API fallbacks derived from the gallery item.
 * Hides itself cleanly if every candidate fails so no broken image icon is ever shown.
 */
export default function ResilientMediaImage({
  src,
  alt,
  className,
  loading = "lazy",
  item = null,
  fallbackSrc = "",
  onExhausted,
}: Props) {
  const candidates = useMemo(
    () => galleryImageFallbackCandidates(src, item, undefined, fallbackSrc),
    [src, item, fallbackSrc],
  );
  const [index, setIndex] = useState(0);
  const [exhausted, setExhausted] = useState(false);
  const notifiedRef = useRef(false);

  useEffect(() => {
    setIndex(0);
    setExhausted(candidates.length === 0);
    notifiedRef.current = false;
  }, [src, item?.id, item?.image_path, item?.imageUrl, item?.image_url, candidates.length]);

  useEffect(() => {
    if (exhausted && !notifiedRef.current) {
      notifiedRef.current = true;
      onExhausted?.();
    }
  }, [exhausted, onExhausted]);

  if (exhausted || candidates.length === 0) {
    return null;
  }

  const current = candidates[Math.min(index, candidates.length - 1)] || fallbackSrc || src;
  if (!current) {
    return null;
  }

  return (
    <img
      src={current}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={loading === "eager" ? "high" : "auto"}
      className={className}
      onError={() => {
        if (index + 1 >= candidates.length) {
          setExhausted(true);
        } else {
          setIndex((prev) => prev + 1);
        }
      }}
    />
  );
}
