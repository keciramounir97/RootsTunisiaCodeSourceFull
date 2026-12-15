import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Home from "../home";
import { TranslationProvider } from "../../context/TranslationContext";
import { ThemeProvider } from "../../context/ThemeContext";

// Mock API client
vi.mock("../../api/client", () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/banner-slides")) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    }),
  },
}));

function renderHomePage() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ThemeProvider>
        <TranslationProvider>
          <Home />
        </TranslationProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

import fr from "../../locales/fr.json";

vi.hoisted(() => {
  window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() });
  const values = new Map([["locale", "fr"]]);
  Object.defineProperty(window, "localStorage", {configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }});
});
afterEach(cleanup);

describe("Regional homepage", () => {
  it("shows the local hero, four linked statistics and the research banner", () => {
    const {container} = renderHomePage();
    expect(screen.getByRole("heading", {level: 1}).textContent).toBe(fr.hero_title);
    expect(screen.getByText(fr.hero_slide_medina)).toBeTruthy();
    for (const [value, path] of [
      [fr.stat_val_years, "/periods"], [fr.stat_val_governorates, "/interactive-map"],
      [fr.stat_val_records, "/gallery/trees"], [fr.stat_val_sources, "/sources"],
    ]) {
      expect(screen.getAllByText(value).some(el => el.closest("a")?.getAttribute("href") === path)).toBe(true);
    }
    expect(screen.getByRole("heading", {name: fr.preserve_lineage_title})).toBeTruthy();
    expect(screen.getByText(fr.preserve_lineage_desc)).toBeTruthy();
  });

  it("loads the two scrolling collections below the map and links every gallery", async () => {
    const {container} = renderHomePage();
    await waitFor(() => expect(container.querySelector("#sources-infinite-marquee h2")).toBeTruthy(), {timeout: 5000});
    const ids = ["atlas-map", "periods-infinite-marquee", "sources-infinite-marquee",
      "genealogical-trees", "heritage-gallery", "articles-section", "archival-collections"];
    await waitFor(() => expect(container.querySelector("#periods-infinite-marquee h2")).toBeTruthy(), {timeout: 5000});
    const sections = Array.from(container.querySelectorAll("section[id]")).filter(el => ids.includes(el.id));
    expect(sections.map(el => el.id)).toEqual(ids);
    for (const section of sections.slice(1,3)) {
      expect(section.querySelectorAll("button").length).toBeGreaterThan(1);
      expect(section.querySelector("h2")?.textContent?.trim()).toBeTruthy();
    }
    const links = screen.getAllByRole("link").map(el => el.getAttribute("href"));
    for (const path of ["/periods", "/sources", "/gallery/trees", "/gallery/images", "/articles",
        "/gallery/documents", "/gallery/books", "/gallery/audios"]) expect(links).toContain(path);
  });
});
