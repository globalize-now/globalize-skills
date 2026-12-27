import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../src/commands/patterns.js";
import { mockApi, runCli } from "./helpers.js";

const REPO = "11111111-1111-4111-8111-111111111111";
const PATTERN = "22222222-2222-4222-8222-222222222222";

const patterns = (...args: string[]) => runCli(register, "patterns", args);

const xmlMapping = { rules: [{ entry: "/resources/string", key: "@name", text: "." }] };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("patterns create", () => {
  it("sends --options with the pattern", async () => {
    const created = { id: PATTERN };
    const requests = mockApi([
      { method: "POST", path: `/api/repositories/${REPO}/patterns`, status: 201, body: created },
    ]);
    const { json, exitCode } = await patterns(
      "create",
      "--repository-id",
      REPO,
      "--pattern",
      "res/{locale}/strings.xml",
      "--file-format",
      "xml",
      "--options",
      JSON.stringify({ xmlMapping }),
    );
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: created });
    expect(requests[0].body).toEqual({
      pattern: "res/{locale}/strings.xml",
      fileFormat: "xml",
      options: { xmlMapping },
    });
  });

  it("reads --options from a file", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "patterns-test-")), "options.json");
    writeFileSync(file, JSON.stringify({ xmlMapping }));
    const requests = mockApi([
      { method: "POST", path: `/api/repositories/${REPO}/patterns`, status: 201, body: { id: PATTERN } },
    ]);
    const { exitCode } = await patterns(
      "create",
      "--repository-id",
      REPO,
      "--pattern",
      "strings.xml",
      "--file-format",
      "xml",
      "--options",
      file,
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toMatchObject({ options: { xmlMapping } });
  });

  it("refuses --options that aren't a JSON object, before calling the API", async () => {
    const requests = mockApi([]);
    const { json, exitCode } = await patterns(
      "create",
      "--repository-id",
      REPO,
      "--pattern",
      "strings.xml",
      "--file-format",
      "xml",
      "--options",
      "{not json",
    );
    expect(exitCode).toBe(1);
    expect(json).toEqual({ error: "Invalid JSON for --options" });
    expect(requests).toEqual([]);
  });
});

describe("patterns update", () => {
  it("sends --options as the pattern's new options", async () => {
    const requests = mockApi([
      { method: "PATCH", path: `/api/repositories/${REPO}/patterns/${PATTERN}`, status: 200, body: { id: PATTERN } },
    ]);
    const { exitCode } = await patterns(
      "update",
      "--repository-id",
      REPO,
      "--pattern-id",
      PATTERN,
      "--options",
      JSON.stringify({ xmlMapping }),
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toEqual({ options: { xmlMapping } });
  });
});

describe("patterns bulk", () => {
  it("passes each pattern's options through", async () => {
    const requests = mockApi([
      { method: "POST", path: `/api/repositories/${REPO}/patterns/bulk`, status: 201, body: { created: [] } },
    ]);
    const list = [{ pattern: "res/{locale}/strings.xml", fileFormat: "xml", options: { xmlMapping } }];
    const { exitCode } = await patterns("bulk", "--repository-id", REPO, "--patterns", JSON.stringify(list));
    expect(exitCode).toBe(0);
    expect(requests[0].body).toEqual({ patterns: list });
  });
});
