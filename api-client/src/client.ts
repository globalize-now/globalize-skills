import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./api-types.js";

export type ApiClient = Client<paths>;

const pkg = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf-8"));

/**
 * Sent on every request, so the API can tell CLI traffic (and a stale global
 * install) from other callers. The API records it only when it matches
 * `globalize-cli-client/<semver>` exactly.
 */
export const USER_AGENT = `globalize-cli-client/${pkg.version as string}`;

export function createApiClient(apiKey: string, apiUrl: string): ApiClient {
  return createClient<paths>({
    baseUrl: apiUrl,
    headers: { Authorization: `Bearer ${apiKey}`, "User-Agent": USER_AGENT },
  });
}

/** The API's error body: `{ code, message, statusCode, details? }`. */
interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

function isApiErrorBody(error: unknown): error is ApiErrorBody {
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as ApiErrorBody).code === "string" &&
    typeof (error as ApiErrorBody).message === "string"
  );
}

/**
 * 403 codes that mean the caller can't act in this organisation at all. Every
 * other 403 is a refusal an agent can act on, so it keeps its code and message:
 * `FEATURE_REQUIRED`, `WORKFLOW_GATE_ADMIN_REQUIRED`, and `FORBIDDEN`. To an API
 * key, `FORBIDDEN` is a role refusal: "Admin access required" for a member's key
 * (deleting a glossary or an Asset), "Sysadmin access required", or an action
 * that must be recorded as a member, refused for a key with no creator. The API
 * also answers `FORBIDDEN` "Not a member of the specified organisation", but only
 * to a session or OAuth caller: a key is bound to its organisation. An invalid or
 * revoked key is a 401.
 */
const AUTH_FAILURE_CODES = new Set(["UNAUTHORIZED", "ORG_ACCESS_DENIED"]);

const AUTH_FAILED = "Authentication failed. Check your API key or run `globalise-now-cli auth login`.";

type ValidationDetail = { path: string; errors: { message: string }[] };

function isValidationDetails(details: unknown): details is ValidationDetail[] {
  return (
    Array.isArray(details) &&
    details.every((d) => typeof d?.path === "string" && Array.isArray(d.errors) && d.errors.length > 0)
  );
}

type UploadReview = { files: { path: string; problems: string[] }[] };

function isUploadReview(details: unknown): details is UploadReview {
  const files = (details as UploadReview | null)?.files;
  return Array.isArray(files) && files.every((f) => typeof f?.path === "string" && Array.isArray(f.problems));
}

/** `CODE: message`, then each invalid field of a `VALIDATION_ERROR` or each refused file of an `UPLOAD_FILE_PROBLEMS`, or any other details as JSON. */
function describeRefusal(error: ApiErrorBody): string {
  const head = `${error.code}: ${error.message}`;
  if (error.details === undefined) return head;
  if (error.code === "VALIDATION_ERROR" && isValidationDetails(error.details)) {
    const fields = error.details.map((d) => `${d.path || "(body)"}: ${d.errors.map((e) => e.message).join(", ")}`);
    return `${head}: ${fields.join("; ")}`;
  }
  if (error.code === "UPLOAD_FILE_PROBLEMS" && isUploadReview(error.details)) {
    const files = error.details.files.filter((f) => f.problems.length > 0);
    return `${head}: ${files.map((f) => `${f.path}: ${f.problems.join(", ")}`).join("; ")}`;
  }
  return `${head} ${JSON.stringify({ details: error.details })}`;
}

export function extractError(response: Response, error: unknown): string {
  const status = response.status;
  const detail = typeof error === "object" && error !== null ? JSON.stringify(error) : String(error);

  if (status === 401) return AUTH_FAILED;
  if (status === 403) {
    if (!isApiErrorBody(error) || AUTH_FAILURE_CODES.has(error.code)) return AUTH_FAILED;
    return describeRefusal(error);
  }
  if (status === 400 && isApiErrorBody(error)) return describeRefusal(error);
  if (status === 404) {
    return `Not found: ${detail}`;
  }
  if (status === 422) {
    return isApiErrorBody(error) ? describeRefusal(error) : `Validation error: ${detail}`;
  }
  if (status >= 500) {
    return "Server error. Try again later.";
  }
  return `Error: ${detail}`;
}

/**
 * A refused request: the message `extractError` gives, plus the status and the
 * API's error body (`code`, `details`) so JSON output can carry them unchanged.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly details: unknown;

  constructor(response: Response, error: unknown) {
    super(extractError(response, error));
    this.name = "ApiError";
    this.status = response.status;
    this.code = isApiErrorBody(error) ? error.code : undefined;
    this.details = isApiErrorBody(error) ? error.details : undefined;
  }
}

export function apiError(response: Response, error: unknown): ApiError {
  return new ApiError(response, error);
}
