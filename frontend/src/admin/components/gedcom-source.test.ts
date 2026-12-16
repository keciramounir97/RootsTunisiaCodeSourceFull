import { describe, expect, it } from "vitest";

if (typeof globalThis.localStorage === "undefined" || typeof globalThis.localStorage?.getItem !== "function") {
  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
      removeItem: (key: string) => memory.delete(key),
      clear: () => memory.clear(),
    },
  });
}

const { parseGedcom } = await import("./TreesBuilder");

const sample = `0 HEAD
1 SOUR MyHeritage
2 VERS 1
0 @S1@ SOUR
1 TITL Registre de l'etat civil de Tunis
1 AUTH Archives nationales
1 PUBL Tunis
1 TEXT Acte de naissance
0 @I1@ INDI
1 NAME Victor /Baraka/
1 SEX M
1 SOUR @S1@
2 PAGE 87
2 DATA
3 TEXT Naissance enregistree a Tunis
1 BIRT
2 DATE 15 NOV 1889
0 TRLR
`;

describe("parseGedcom archive sources", () => {
  it("uses the source record text instead of a pointer", () => {
    const people = parseGedcom(sample);
    const person = people.find((item) => item.id === "@I1@");
    expect(person).toBeTruthy();
    expect(person.archiveSource).not.toMatch(/@S1@/);
    expect(person.archiveSource).toContain("Registre de l'etat civil de Tunis");
    expect(person.archiveSource).toContain("87");
    expect(person.archiveSource).toContain("Naissance enregistree a Tunis");
  });

  it("keeps a written source line as text", () => {
    const people = parseGedcom(`0 HEAD
1 GEDC
2 VERS 5.5.1
0 @I2@ INDI
1 NAME Amina /Baraka/
1 SOUR Archives de la famille Baraka
0 TRLR
`);
    expect(people[0].archiveSource).toBe("Archives de la famille Baraka");
  });
});
