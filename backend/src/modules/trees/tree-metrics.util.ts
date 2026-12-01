import {
  detectGedcomXFormat,
  parseGedcomXFromJson,
  parseGedcomXFromXml,
} from "../../common/utils/gedcomx.util";

export interface ExactTreeMetrics {
  individuals: number;
  generations: number;
}

/**
 * Computes exact generational depth by traversing parent-child relationships.
 * Mirrors frontend `computeRealGenerations` 1:1 so tree cards and modals always agree.
 */
export function computeRealGenerationsFromPeople(people: any[]): number {
  if (!Array.isArray(people) || people.length === 0) return 0;
  if (people.length === 1) return 1;

  const idMap = new Map<string, any>();
  for (const p of people) {
    if (p && p.id != null) {
      idMap.set(String(p.id).trim(), p);
    }
  }

  const parentsOf = new Map<string, Set<string>>();
  for (const p of people) {
    if (!p || p.id == null) continue;
    const pid = String(p.id).trim();
    if (!parentsOf.has(pid)) parentsOf.set(pid, new Set());

    const fId = p.father || p.father_id || p.fatherId;
    if (fId && idMap.has(String(fId).trim())) {
      parentsOf.get(pid)!.add(String(fId).trim());
    }

    const mId = p.mother || p.mother_id || p.motherId;
    if (mId && idMap.has(String(mId).trim())) {
      parentsOf.get(pid)!.add(String(mId).trim());
    }

    if (Array.isArray(p.parents)) {
      for (const parentId of p.parents) {
        const pStr = String(parentId).trim();
        if (idMap.has(pStr)) parentsOf.get(pid)!.add(pStr);
      }
    }

    if (Array.isArray(p.children)) {
      for (const chId of p.children) {
        const cStr = String(chId).trim();
        if (idMap.has(cStr)) {
          if (!parentsOf.has(cStr)) parentsOf.set(cStr, new Set());
          parentsOf.get(cStr)!.add(pid);
        }
      }
    }
  }

  const memo = new Map<string, number>();

  function getDepth(id: string, visited: Set<string>): number {
    if (memo.has(id)) return memo.get(id)!;
    if (visited.has(id)) return 1;

    const parents = parentsOf.get(id);
    if (!parents || parents.size === 0) {
      memo.set(id, 1);
      return 1;
    }

    const nextVisited = new Set(visited);
    nextVisited.add(id);

    let maxParentDepth = 0;
    for (const parentId of parents) {
      maxParentDepth = Math.max(maxParentDepth, getDepth(parentId, nextVisited));
    }

    const depth = maxParentDepth + 1;
    memo.set(id, depth);
    return depth;
  }

  let maxDepth = 1;
  for (const p of people) {
    if (p && p.id != null) {
      maxDepth = Math.max(maxDepth, getDepth(String(p.id).trim(), new Set()));
    }
  }

  return maxDepth;
}

/**
 * Parses GEDCOM 5.5.1 or GEDCOM X (JSON/XML) content and returns exact
 * individual and generation counts matching the frontend modal visualizer.
 */
export function computeExactTreeMetricsFromContent(
  rawContent: string,
  filename = "tree.ged",
): ExactTreeMetrics | null {
  const text = String(rawContent || "").replace(/^\uFEFF/, "").trim();
  if (!text) return null;

  const format = detectGedcomXFormat(text, filename);
  if (format === "json") {
    try {
      const data = JSON.parse(text);
      const parsed = parseGedcomXFromJson(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          individuals: parsed.length,
          generations: computeRealGenerationsFromPeople(parsed),
        };
      }
    } catch {
      return null;
    }
  }

  if (format === "xml") {
    try {
      const parsed = parseGedcomXFromXml(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          individuals: parsed.length,
          generations: computeRealGenerationsFromPeople(parsed),
        };
      }
    } catch {
      return null;
    }
  }

  // GEDCOM 5.5.1
  const families = new Map<string, { husb?: string; wife?: string; chil: string[] }>();
  const famcByPerson = new Map<string, string[]>();
  const indiIds: string[] = [];
  const seenIndi = new Set<string>();

  let currentFam: string | null = null;
  let currentIndi: string | null = null;

  for (const rawLine of text.split(/\r\n|\n|\r/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === "0") {
      currentFam = null;
      currentIndi = null;
      const hasPointer = String(parts[1] || "").startsWith("@");
      const pointer = hasPointer ? parts[1] : null;
      const tag = String(hasPointer ? parts[2] : parts[1] || "").toUpperCase();
      if (tag === "FAM" && pointer) {
        currentFam = pointer;
        if (!families.has(pointer)) families.set(pointer, { chil: [] });
      } else if (tag === "INDI" && pointer) {
        currentIndi = pointer;
        if (!seenIndi.has(pointer)) {
          seenIndi.add(pointer);
          indiIds.push(pointer);
        }
      }
      continue;
    }

    const tag = String(parts[1] || "").toUpperCase();
    const value = String(parts[2] || "").trim();

    if (currentFam) {
      const fam = families.get(currentFam)!;
      if (tag === "HUSB" && value) fam.husb = value;
      if (tag === "WIFE" && value) fam.wife = value;
      if (tag === "CHIL" && value) fam.chil.push(value);
    }

    if (currentIndi && tag === "FAMC" && value) {
      if (!famcByPerson.has(currentIndi)) famcByPerson.set(currentIndi, []);
      famcByPerson.get(currentIndi)!.push(value);
    }
  }

  if (indiIds.length === 0) return null;

  const peopleProxy = indiIds.map((id) => {
    const famIds = famcByPerson.get(id) || [];
    const parents: string[] = [];
    for (const famId of famIds) {
      const fam = families.get(famId);
      if (fam?.husb) parents.push(fam.husb);
      if (fam?.wife) parents.push(fam.wife);
    }
    return {
      id,
      father: parents[0] || null,
      mother: parents[1] || null,
      parents,
      children: [] as string[],
    };
  });

  const byId = new Map(peopleProxy.map((p) => [p.id, p]));
  for (const fam of families.values()) {
    for (const childId of fam.chil) {
      if (fam.husb && byId.has(fam.husb)) {
        const dad = byId.get(fam.husb)!;
        if (!dad.children.includes(childId)) dad.children.push(childId);
      }
      if (fam.wife && byId.has(fam.wife)) {
        const mom = byId.get(fam.wife)!;
        if (!mom.children.includes(childId)) mom.children.push(childId);
      }
      const childRec = byId.get(childId);
      if (childRec) {
        if (fam.husb && !childRec.parents.includes(fam.husb)) childRec.parents.push(fam.husb);
        if (fam.wife && !childRec.parents.includes(fam.wife)) childRec.parents.push(fam.wife);
        if (fam.husb && !childRec.father) childRec.father = fam.husb;
        if (fam.wife && !childRec.mother) childRec.mother = fam.wife;
      }
    }
  }

  return {
    individuals: indiIds.length,
    generations: computeRealGenerationsFromPeople(peopleProxy),
  };
}
