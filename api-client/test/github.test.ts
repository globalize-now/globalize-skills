import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../src/commands/github.js";
import { mockApi, runCli } from "./helpers.js";

const github = (...args: string[]) => runCli(register, "github", args);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("github xml-mapping-preview", () => {
  const route = "/api/github/installations/42/repos/acme/web/xml-mapping-preview";
  const preview = { suggestion: { rules: [] }, preview: null };

  it("asks for a suggestion for a file at a ref and prints the preview", async () => {
    const requests = mockApi([{ method: "POST", path: route, body: preview }]);
    const { json, exitCode } = await github(
      "xml-mapping-preview",
      "--installation-id",
      "42",
      "--owner",
      "acme",
      "--repo",
      "web",
      "--ref",
      "main",
      "--path",
      "res/values/strings.xml",
    );
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: preview });
    expect(requests[0].body).toEqual({ ref: "main", path: "res/values/strings.xml" });
  });

  it("previews a given --xml-mapping in place of the suggestion", async () => {
    const xmlMapping = { rules: [{ entry: "/resources/string", key: "@name", text: "." }] };
    const requests = mockApi([{ method: "POST", path: route, body: preview }]);
    await github(
      "xml-mapping-preview",
      "--installation-id",
      "42",
      "--owner",
      "acme",
      "--repo",
      "web",
      "--ref",
      "main",
      "--path",
      "strings.xml",
      "--xml-mapping",
      JSON.stringify(xmlMapping),
    );
    expect(requests[0].body).toEqual({ ref: "main", path: "strings.xml", xmlMapping });
  });
});
