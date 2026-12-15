import * as path from "path";

export type StoredFilePayload = {
  data: Buffer;
  mimeType: string;
  filename: string;
};

export const toStoredBuffer = (value: unknown): Buffer | null => {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value.length ? value : null;
  if (value instanceof Uint8Array) {
    const buffer = Buffer.from(value);
    return buffer.length ? buffer : null;
  }
  if (typeof value === "string") {
    const buffer = Buffer.from(value, "base64");
    return buffer.length ? buffer : null;
  }
  return null;
};

export const filenameFromStoredPath = (
  storedPath: unknown,
  fallback = "download",
) => {
  const raw = String(storedPath || "").trim();
  const filename = raw ? path.basename(raw) : "";
  return filename || fallback;
};

export const getStoredFilePayload = (
  row: Record<string, unknown> | null | undefined,
  dataKey: string,
  mimeKey: string,
  pathKey: string,
  fallbackMimeType = "application/octet-stream",
  fallbackFilename = "download",
): StoredFilePayload | null => {
  const data = toStoredBuffer(row?.[dataKey]);
  if (!data) return null;

  return {
    data,
    mimeType: String(row?.[mimeKey] || fallbackMimeType),
    filename: filenameFromStoredPath(row?.[pathKey], fallbackFilename),
  };
};

const columnCache = new WeakMap<object, Map<string, string[]>>();

/**
 * Memoized SQL column list excluding heavy LONGBLOB/LONGTEXT columns on list endpoints.
 * Falls back safely to ['*'] if columnInfo is unavailable (e.g. in unit-test stubs).
 */
export async function getSelectColumnsWithoutBlobs(
  knex: any,
  tableName: string,
  excludeCols: string[],
): Promise<string[]> {
  try {
    if (!knex || typeof knex !== "function") return [`${tableName}.*`];
    let byTable = columnCache.get(knex);
    if (!byTable) {
      byTable = new Map<string, string[]>();
      columnCache.set(knex, byTable);
    }
    let colNames = byTable.get(tableName);
    if (!colNames) {
      const qb = knex(tableName);
      if (!qb || typeof qb.columnInfo !== "function") return [`${tableName}.*`];
      const info = await qb.columnInfo();
      const keys = Object.keys(info || {});
      if (!keys.length) return [`${tableName}.*`];
      colNames = keys;
      byTable.set(tableName, colNames);
    }
    const excluded = new Set(excludeCols.map((c) => c.toLowerCase()));
    const filtered = colNames
      .filter((c) => !excluded.has(c.toLowerCase()))
      .map((c) => `${tableName}.${c}`);
    return filtered.length ? filtered : [`${tableName}.*`];
  } catch {
    return [`${tableName}.*`];
  }
}

export function invalidateColumnCache(knex: any, tableName?: string) {
  if (!knex || typeof knex !== "function") return;
  const byTable = columnCache.get(knex);
  if (!byTable) return;
  if (tableName) byTable.delete(tableName);
  else byTable.clear();
}

/**
 * Serves a DB-stored Buffer with 1-year immutable Cache-Control AND HTTP 206 Range
 * streaming so HTML5 <audio> scrubbing and PDF viewers stream instantaneously.
 */
export function sendStoredPayloadWithRange(
  req: any,
  res: any,
  payload: StoredFilePayload,
  cacheControl = "public, max-age=31536000, immutable",
) {
  const total = payload.data.length;
  res.setHeader("Cache-Control", cacheControl);
  res.setHeader("Accept-Ranges", "bytes");
  res.type(payload.mimeType);

  const rangeHeader = String(req?.headers?.range || "").trim();
  if (rangeHeader && rangeHeader.startsWith("bytes=") && total > 0) {
    const match = rangeHeader.replace(/^bytes=/, "").split(",")[0].trim().match(/^(\d*)-(\d*)$/);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      if (!isNaN(start) && !isNaN(end) && start >= 0 && start <= end && start < total) {
        const chunk = payload.data.subarray(start, end + 1);
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", String(chunk.length));
        return res.send(chunk);
      }
    }
  }

  res.setHeader("Content-Length", String(total));
  return res.send(payload.data);
}
