import { describe, expect, it, vi } from "vitest";

vi.mock("../../api/helpers", () => ({
  getApiRoot: () => "https://server.example.test",
}));

import {
  galleryImageFallbackCandidates,
  resolveAnyMediaUrl,
  resolveGalleryItemUrl,
} from "../gallerySocial";

describe("gallery media URL resolution", () => {
  it("keeps frontend Vite assets on the SPA origin", () => {
    expect(resolveAnyMediaUrl("/assets/medina-tunis.jpg")).toBe("/assets/medina-tunis.jpg");
  });

  it("prefixes API uploads with the API root", () => {
    expect(resolveAnyMediaUrl("/uploads/gallery/photo.jpg")).toBe(
      "https://server.example.test/uploads/gallery/photo.jpg",
    );
  });

  it("maps bare image filenames into uploads/gallery", () => {
    expect(resolveAnyMediaUrl("tunisia-medina.jpg")).toBe(
      "https://server.example.test/uploads/gallery/tunisia-medina.jpg",
    );
  });

  it("uses durable API image stream for numeric gallery ids", () => {
    expect(
      resolveGalleryItemUrl({
        id: 42,
        image_path: "/uploads/tunisia-medina.jpg",
      }),
    ).toBe("https://server.example.test/api/gallery/42/image");
  });

  it("builds non-hardcoded fallback candidates including legacy root uploads", () => {
    const candidates = galleryImageFallbackCandidates(
      "https://server.example.test/api/gallery/7/image",
      { id: 7, image_path: "/uploads/tunisia-eljem.jpg" },
      undefined,
      "/assets/fallback.jpg",
    );
    expect(candidates[0]).toContain("/api/gallery/7/image");
    expect(candidates).toContain("https://server.example.test/uploads/gallery/tunisia-eljem.jpg");
    expect(candidates).toContain("https://server.example.test/uploads/tunisia-eljem.jpg");
    expect(candidates).toContain("/assets/fallback.jpg");
  });

  it("never generates /uploads/gallery/<uuid> fallbacks for expired blob URLs or non-image paths", () => {
    const blobCandidates = galleryImageFallbackCandidates(
      "blob:https://rootstunisia.com/118c810d-c1d7-4c0c-a5a2-be67a28b2a81",
      { id: "u1", imageUrl: "blob:https://rootstunisia.com/118c810d-c1d7-4c0c-a5a2-be67a28b2a81" },
      undefined,
      "/assets/fallback.jpg",
    );
    expect(blobCandidates.some((c) => c.includes("/uploads/"))).toBe(false);
    expect(blobCandidates).toEqual(["/assets/fallback.jpg"]);

    const pdfCandidates = galleryImageFallbackCandidates(
      "https://server.example.test/uploads/books/document-653c1d8a.pdf",
      { id: "b1", file_path: "/uploads/books/document-653c1d8a.pdf" },
      undefined,
      "/assets/fallback.jpg",
    );
    expect(pdfCandidates.some((c) => c.includes("/uploads/gallery/"))).toBe(false);
  });
});
