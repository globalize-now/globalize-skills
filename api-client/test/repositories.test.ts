import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../src/commands/repositories.js";
import { mockApi, runCli } from "./helpers.js";

const PROJECT = "11111111-1111-4111-8111-111111111111";

const repositories = (...args: string[]) => runCli(register, "repositories", args);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("repositories create", () => {
  it("passes each pattern's options through", async () => {
    const requests = mockApi([{ method: "POST", path: "/api/repositories", status: 201, body: { id: "r" } }]);
    const patterns = [
      {
        pattern: "res/{locale}/strings.xml",
        fileFormat: "xml",
        options: { xmlMapping: { rules: [{ entry: "/resources/string", key: "@name", text: "." }] } },
      },
    ];
    const { exitCode } = await repositories(
      "create",
      "--project-id",
      PROJECT,
      "--git-url",
      "https://github.com/acme/app",
      "--provider",
      "github",
      "--patterns",
      JSON.stringify(patterns),
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toMatchObject({ patterns });
  });

  it("refuses --patterns that isn't JSON, before calling the API", async () => {
    const requests = mockApi([]);
    const { json, exitCode } = await repositories(
      "create",
      "--project-id",
      PROJECT,
      "--git-url",
      "https://github.com/acme/app",
      "--provider",
      "github",
      "--patterns",
      "[nope",
    );
    expect(exitCode).toBe(1);
    expect(json).toEqual({ error: "Invalid JSON for --patterns" });
    expect(requests).toEqual([]);
  });
});
