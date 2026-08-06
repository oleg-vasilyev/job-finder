// Reading one `multipart/form-data` upload back into a name, a type and a byte
// count.
//
// This is the only place in the harness that parses rather than records, and it
// earns it: the CV reaches Trello through a `FormData` that undici serialises,
// and until something received one, nothing in this project had ever checked that
// the PDF arrives with a filename on it. A unit cannot — `fetch` is a `vi.fn()`
// there, so the body is asserted by having been constructed.

const BOUNDARY = /boundary=(?<boundary>[^;]+)/;

const HEADER_END = "\r\n\r\n";

const CRLF = 2;

const NOT_FOUND = -1;

const NOTHING = 0;

const HEAD_CHARS = 16;

export interface UploadedFile {
  readonly field: string;
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: number;
  readonly head: string;
}

const quotedAfter = (headers: string, key: string): string =>
  new RegExp(`${key}="([^"]*)"`).exec(headers)?.[1] ?? "";

const headerValue = (headers: string, key: string): string =>
  new RegExp(`^${key}:\\s*(.+)$`, "im").exec(headers)?.[1]?.trim() ?? "";

const partsBetween = (body: Buffer, separator: Buffer): Buffer[] => {
  const parts: Buffer[] = [];

  let at = body.indexOf(separator);
  while (at !== NOT_FOUND) {
    const next = body.indexOf(separator, at + separator.length);
    parts.push(body.subarray(at + separator.length, next === NOT_FOUND ? body.length : next));
    at = next;
  }

  return parts;
};

const fileIn = (part: Buffer): UploadedFile | null => {
  const headerEnd = part.indexOf(HEADER_END);
  if (headerEnd === NOT_FOUND) {
    return null;
  }

  const headers = part.subarray(NOTHING, headerEnd).toString("utf8");
  const name = quotedAfter(headers, "filename");
  if (!name) {
    return null;
  }

  const payload = part.subarray(headerEnd + HEADER_END.length, part.length - CRLF);

  return {
    field: quotedAfter(headers, "name"),
    name,
    mimeType: headerValue(headers, "content-type"),
    bytes: payload.length,
    head: payload.subarray(NOTHING, HEAD_CHARS).toString("utf8"),
  };
};

export const uploadedFileIn = (body: Buffer, contentType: string): UploadedFile | null => {
  const boundary = BOUNDARY.exec(contentType)?.groups?.["boundary"];
  if (boundary === undefined) {
    return null;
  }

  for (const part of partsBetween(body, Buffer.from(`--${boundary}`))) {
    const file = fileIn(part);
    if (file !== null) {
      return file;
    }
  }

  return null;
};

export const isUploadedFile = (value: unknown): value is UploadedFile =>
  typeof value === "object" && value !== null && "bytes" in value && "mimeType" in value;
