import { readFileSync } from "node:fs";

/**
 * A flag taking a JSON object inline or, when the value doesn't start with `{`,
 * the path of a file holding one: an XML mapping is easier kept in a file.
 */
export function parseJsonObjectFlag(flag: string, value: string): Record<string, unknown> {
  const inline = value.trimStart().startsWith("{");
  let text = value;
  if (!inline) {
    try {
      text = readFileSync(value, "utf-8");
    } catch {
      throw new Error(`${flag} takes a JSON object or the path of a file holding one; cannot read ${value}`);
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON for ${flag}${inline ? "" : ` in ${value}`}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${flag} must be a JSON object`);
  }
  return parsed as Record<string, unknown>;
}

/** An xml-mapping-preview body: the file at `ref`, and the mapping to preview in place of the suggestion, if any. */
export function xmlMappingPreviewBodyOf(opts: { ref: string; path: string; xmlMapping?: string }) {
  return {
    ref: opts.ref,
    path: opts.path,
    ...(opts.xmlMapping === undefined ? {} : { xmlMapping: parseJsonObjectFlag("--xml-mapping", opts.xmlMapping) }),
  };
}
