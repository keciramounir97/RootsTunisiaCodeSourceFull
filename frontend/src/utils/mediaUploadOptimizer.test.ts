// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  extractAudioDurationSeconds,
  formatBytes,
  optimizeFormDataImages,
  optimizeImageForUpload,
} from "./mediaUploadOptimizer";

describe("mediaUploadOptimizer", () => {
  it("formats byte sizes cleanly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
  });

  it("preserves small images, SVGs, GIFs, and non-image files untouched", async () => {
    const smallJpg = new File([new Uint8Array(1024)], "thumb.jpg", { type: "image/jpeg" });
    const svg = new File(["<svg></svg>"], "crest.svg", { type: "image/svg+xml" });
    const gedcom = new File(["0 HEAD\n0 TRLR"], "tree.ged", { type: "text/plain" });

    expect(await optimizeImageForUpload(smallJpg)).toBe(smallJpg);
    expect(await optimizeImageForUpload(svg)).toBe(svg);
    expect(await optimizeImageForUpload(gedcom)).toBe(gedcom);
  });

  it("passes FormData without large raster images through unchanged", async () => {
    const fd = new FormData();
    fd.append("title", "Archival Entry");
    fd.append("file", new File(["0 HEAD\n0 TRLR"], "lineage.ged", { type: "text/plain" }));
    const out = await optimizeFormDataImages(fd);
    expect(out).toBe(fd);
    expect(out.get("title")).toBe("Archival Entry");
  });

  it("safely returns 0 audio duration when codec metadata is unavailable in jsdom", async () => {
    const mp3 = new File([new Uint8Array(64)], "oral-history.mp3", { type: "audio/mpeg" });
    const duration = await extractAudioDurationSeconds(mp3);
    expect(duration).toBe(0);
  });
});
