import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../src/commands/workflows.js";
import { mockApi, runCli } from "./helpers.js";

const WF = "11111111-1111-4111-8111-111111111111";
const RUN = "22222222-2222-4222-8222-222222222222";
const TM = "33333333-3333-4333-8333-333333333333";

const workflows = (...args: string[]) => runCli(register, "workflows", args);

function definition(inputType: "github" | "gitlab" | "contentful", declared: string[]) {
  return {
    input: { id: "in-1", type: inputType, config: {} },
    targetLanguages: { declared, discovery: false },
    steps: [{ id: "s-1" }],
    outputs: [{ id: "o-1" }],
    assets: { source: "repository" },
  };
}

function workflowDetail(inputType: "github" | "gitlab" | "contentful", number: number, declared: string[]) {
  return {
    id: WF,
    name: "acme/web",
    currentVersion: { id: "v", number, definition: definition(inputType, declared) },
  };
}

/** A run the API reports: completed, its GitHub Output failed to deliver. */
const completedUndeliveredRun = {
  id: RUN,
  workflowId: WF,
  number: 4,
  status: "completed",
  version: { id: "v", number: 2 },
  trigger: { kind: "manual", branch: "main", commit: "abc", delivery: "pr", requestedBy: null },
  failure: null,
  lanes: [
    {
      locale: "fr",
      status: "completed",
      steps: [
        {
          actions: [
            { type: "translate", progress: { done: 10, total: 12, failed: 2 } },
            { type: "qa", progress: { done: 99, total: 99, failed: 0 } },
          ],
        },
        { actions: [{ type: "translate", progress: { done: 3, total: 3, failed: 0 } }] },
      ],
    },
  ],
  outputs: [
    {
      id: "o-1",
      type: "github",
      attempts: 1,
      outcome: { status: "failed", trigger: "initial", branch: "main", method: "pr", error: "boom" },
    },
  ],
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:05:00.000Z",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("workflows preview-setup", () => {
  it("posts the repository and every override, and prints the preview", async () => {
    const preview = { ready: true, previewHash: "h1", name: "acme/web" };
    const requests = mockApi([{ method: "POST", path: "/api/workflows/setup/preview", body: preview }]);

    const patterns = [
      { pattern: "_locales/{locale}/messages.json", format: "chrome-messages", pathLocales: { "pt-BR": "pt_BR" } },
      {
        pattern: "res/{locale}/strings.xml",
        format: "xml",
        options: { xmlMapping: { rules: [{ entry: "/resources/string", key: "@name", text: "." }] } },
      },
    ];
    const { json, exitCode } = await workflows(
      "preview-setup",
      "--installation-id",
      "42",
      "--repository",
      "acme/web",
      "--branches",
      "main, develop",
      "--patterns",
      JSON.stringify(patterns),
      "--source-language",
      "en",
      "--target-languages",
      "fr,de",
      "--name",
      "Web",
      "--translation-memory-id",
      TM,
      "--import",
      "reviewed",
    );

    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: preview });
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toEqual({
      installationId: 42,
      repository: "acme/web",
      branches: ["main", "develop"],
      patterns,
      sourceLanguage: "en",
      targetLanguages: ["fr", "de"],
      name: "Web",
      translationMemoryId: TM,
      import: "reviewed",
    });
  });

  it("sends only what was given", async () => {
    const requests = mockApi([
      { method: "POST", path: "/api/workflows/setup/preview", body: { ready: false, needs: [] } },
    ]);
    await workflows("preview-setup", "--installation-id", "42", "--repository", "acme/web");
    expect(requests[0].body).toEqual({ installationId: 42, repository: "acme/web" });
  });

  it("refuses --patterns that isn't a JSON array, sending nothing", async () => {
    const requests = mockApi([]);
    const { json, exitCode } = await workflows(
      "preview-setup",
      "--installation-id",
      "42",
      "--repository",
      "acme/web",
      "--patterns",
      '{"pattern":"x"}',
    );
    expect(exitCode).toBe(1);
    expect(json.error).toMatch(/--patterns must be a JSON array/);
    expect(requests).toHaveLength(0);
  });

  it("prints a 409 REPOSITORY_HELD_BY_PROJECT with its code and details", async () => {
    const refusal = {
      code: "REPOSITORY_HELD_BY_PROJECT",
      message: "Project Web translates acme/web: continue with the Project tools",
      statusCode: 409,
      details: { projectId: "p-1", projectName: "Web", repositoryId: "r-1" },
    };
    mockApi([{ method: "POST", path: "/api/workflows/setup/preview", status: 409, body: refusal }]);
    const { json, exitCode } = await workflows("preview-setup", "--installation-id", "42", "--repository", "acme/web");
    expect(exitCode).toBe(1);
    expect(json).toEqual({
      error: `Error: ${JSON.stringify(refusal)}`,
      status: 409,
      code: "REPOSITORY_HELD_BY_PROJECT",
      details: refusal.details,
    });
  });
});

describe("workflows preview-setup on GitLab", () => {
  const CONNECTION = "44444444-4444-4444-8444-444444444444";

  it("posts provider gitlab, the connection and a nested path, with the overrides", async () => {
    const requests = mockApi([
      { method: "POST", path: "/api/workflows/setup/preview", body: { ready: true, previewHash: "h1" } },
    ]);
    const { exitCode } = await workflows(
      "preview-setup",
      "--gitlab-connection",
      CONNECTION,
      "--repository",
      "acme/platform/web",
      "--branches",
      "main",
      "--target-languages",
      "fr,de",
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toEqual({
      provider: "gitlab",
      connectionId: CONNECTION,
      repository: "acme/platform/web",
      branches: ["main"],
      targetLanguages: ["fr", "de"],
    });
  });

  it("sends a numeric --repository as the project id", async () => {
    const requests = mockApi([
      { method: "POST", path: "/api/workflows/setup/preview", body: { ready: false, needs: [] } },
    ]);
    await workflows("preview-setup", "--gitlab-connection", CONNECTION, "--repository", "1234");
    expect(requests[0].body).toEqual({ provider: "gitlab", connectionId: CONNECTION, repository: 1234 });
  });

  it("setup posts the GitLab body plus the previewHash", async () => {
    const requests = mockApi([{ method: "POST", path: "/api/workflows/setup", status: 201, body: { id: WF } }]);
    const { exitCode } = await workflows(
      "setup",
      "--gitlab-connection",
      CONNECTION,
      "--repository",
      "acme/web",
      "--preview-hash",
      "h1",
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toEqual({
      provider: "gitlab",
      connectionId: CONNECTION,
      repository: "acme/web",
      previewHash: "h1",
    });
  });

  it("prints gitlab_hook_registration_failed with its code and details", async () => {
    const refusal = {
      code: "WORKFLOW_DEFINITION_INVALID",
      message: "The GitLab project hook could not be registered: the connection's user must be a Maintainer",
      statusCode: 400,
      details: { issues: [{ code: "gitlab_hook_registration_failed" }] },
    };
    mockApi([{ method: "POST", path: "/api/workflows/setup", status: 400, body: refusal }]);
    const { json, exitCode } = await workflows(
      "setup",
      "--gitlab-connection",
      CONNECTION,
      "--repository",
      "acme/web",
      "--preview-hash",
      "h1",
    );
    expect(exitCode).toBe(1);
    expect(json.code).toBe("WORKFLOW_DEFINITION_INVALID");
    expect(json.details).toEqual(refusal.details);
  });

  it("refuses both --installation-id and --gitlab-connection, sending nothing", async () => {
    const requests = mockApi([]);
    const { json, exitCode } = await workflows(
      "preview-setup",
      "--installation-id",
      "42",
      "--gitlab-connection",
      CONNECTION,
      "--repository",
      "acme/web",
    );
    expect(exitCode).toBe(1);
    expect(json.error).toMatch(/not both/);
    expect(requests).toHaveLength(0);
  });

  it("refuses neither, sending nothing", async () => {
    const requests = mockApi([]);
    const { json, exitCode } = await workflows("preview-setup", "--repository", "acme/web");
    expect(exitCode).toBe(1);
    expect(json.error).toMatch(/--installation-id .* or --gitlab-connection/);
    expect(requests).toHaveLength(0);
  });
});

describe("workflows setup", () => {
  it("posts the same body plus the previewHash", async () => {
    const setUp = { workflow: { id: WF, name: "acme/web" } };
    const requests = mockApi([{ method: "POST", path: "/api/workflows/setup", status: 201, body: setUp }]);
    const { json, exitCode } = await workflows(
      "setup",
      "--installation-id",
      "42",
      "--repository",
      "acme/web",
      "--target-languages",
      "fr",
      "--preview-hash",
      "h1",
    );
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: setUp });
    expect(requests[0].body).toEqual({
      installationId: 42,
      repository: "acme/web",
      targetLanguages: ["fr"],
      previewHash: "h1",
    });
  });

  it("prints a stale preview's code", async () => {
    mockApi([
      {
        method: "POST",
        path: "/api/workflows/setup",
        status: 409,
        body: { code: "WORKFLOW_PREVIEW_STALE", message: "Changed since the preview", statusCode: 409 },
      },
    ]);
    const { json } = await workflows(
      "setup",
      "--installation-id",
      "42",
      "--repository",
      "acme/web",
      "--preview-hash",
      "h1",
    );
    expect(json.code).toBe("WORKFLOW_PREVIEW_STALE");
  });

  it("requires --preview-hash", async () => {
    mockApi([]);
    await expect(workflows("setup", "--installation-id", "42", "--repository", "acme/web")).rejects.toThrow(
      /--preview-hash/,
    );
  });
});

describe("workflows list / get", () => {
  it("lists Workflows", async () => {
    const list = [{ id: WF, name: "acme/web" }];
    const requests = mockApi([{ method: "GET", path: "/api/workflows", body: list }]);
    const { json } = await workflows("list");
    expect(json).toEqual({ data: list });
    expect(requests[0].method).toBe("GET");
  });

  it("gets one Workflow", async () => {
    const detail = workflowDetail("github", 3, ["fr"]);
    mockApi([{ method: "GET", path: `/api/workflows/${WF}`, body: detail }]);
    const { json } = await workflows("get", "--id", WF);
    expect(json).toEqual({ data: detail });
  });
});

describe("workflows languages", () => {
  it("publishes the current version's definition with only the declared targets changed, passing baseVersion", async () => {
    const published = { published: true, workflow: { id: WF } };
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("github", 3, ["fr"]) },
      { method: "PUT", path: `/api/workflows/${WF}/definition`, body: published },
    ]);
    const { json, exitCode } = await workflows("languages", "--id", WF, "--target-languages", "fr,de,ja");
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: published });
    const put = requests.find((r) => r.method === "PUT")!;
    expect(put.query).toEqual({ baseVersion: "3" });
    expect(put.body).toEqual({
      ...definition("github", []),
      targetLanguages: { declared: ["fr", "de", "ja"], discovery: false },
    });
  });

  it("starts from --base-version when given", async () => {
    const requests = mockApi([
      {
        method: "GET",
        path: `/api/workflows/${WF}/versions/2`,
        body: { id: "v2", number: 2, definition: definition("github", ["fr"]) },
      },
      { method: "PUT", path: `/api/workflows/${WF}/definition`, body: { published: true } },
    ]);
    await workflows("languages", "--id", WF, "--target-languages", "de", "--base-version", "2");
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      `GET /api/workflows/${WF}/versions/2`,
      `PUT /api/workflows/${WF}/definition`,
    ]);
    expect(requests[1].query).toEqual({ baseVersion: "2" });
  });

  it("prints a stale base version's code", async () => {
    mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("github", 3, ["fr"]) },
      {
        method: "PUT",
        path: `/api/workflows/${WF}/definition`,
        status: 409,
        body: { code: "WORKFLOW_BASE_VERSION_STALE", message: "Version 4 was published since", statusCode: 409 },
      },
    ]);
    const { json, exitCode } = await workflows("languages", "--id", WF, "--target-languages", "de");
    expect(exitCode).toBe(1);
    expect(json.code).toBe("WORKFLOW_BASE_VERSION_STALE");
  });
});

describe("workflows runs", () => {
  it("start delivers a GitHub Workflow by pull request unless told otherwise", async () => {
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("github", 2, ["fr"]) },
      { method: "POST", path: `/api/workflows/${WF}/runs`, status: 201, body: completedUndeliveredRun },
    ]);
    const { json, exitCode } = await workflows("runs", "start", "--workflow-id", WF);
    expect(exitCode).toBe(0);
    expect(requests.find((r) => r.method === "POST")!.body).toEqual({ delivery: "pr" });
    expect(json.data.id).toBe(RUN);
  });

  it("start delivers a GitLab Workflow by merge request unless told otherwise", async () => {
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("gitlab", 1, ["fr"]) },
      { method: "POST", path: `/api/workflows/${WF}/runs`, status: 201, body: completedUndeliveredRun },
    ]);
    await workflows("runs", "start", "--workflow-id", WF);
    expect(requests[1].body).toEqual({ delivery: "pr" });
  });

  it("start passes --delivery push and --branch without reading the Workflow", async () => {
    const requests = mockApi([
      { method: "POST", path: `/api/workflows/${WF}/runs`, status: 201, body: completedUndeliveredRun },
    ]);
    await workflows("runs", "start", "--workflow-id", WF, "--delivery", "push", "--branch", "develop");
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toEqual({ branch: "develop", delivery: "push" });
  });

  it("start sends no delivery for a Contentful Workflow", async () => {
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("contentful", 1, ["fr"]) },
      { method: "POST", path: `/api/workflows/${WF}/runs`, status: 201, body: completedUndeliveredRun },
    ]);
    await workflows("runs", "start", "--workflow-id", WF);
    expect(requests.find((r) => r.method === "POST")!.body).toEqual({});
  });

  it("start prints a 402 out of credit with its code", async () => {
    mockApi([
      {
        method: "POST",
        path: `/api/workflows/${WF}/runs`,
        status: 402,
        body: { code: "INSUFFICIENT_CREDITS", message: "Out of credits", statusCode: 402 },
      },
    ]);
    const { json, exitCode } = await workflows("runs", "start", "--workflow-id", WF, "--delivery", "pr");
    expect(exitCode).toBe(1);
    expect(json).toMatchObject({ status: 402, code: "INSUFFICIENT_CREDITS" });
  });

  it("get reports a completed run whose Output failed as completed, with no pull request", async () => {
    mockApi([{ method: "GET", path: `/api/workflow-runs/${RUN}`, body: completedUndeliveredRun }]);
    const { json } = await workflows("runs", "get", "--id", RUN);
    expect(json.data).toEqual({
      id: RUN,
      workflowId: WF,
      number: 4,
      status: "completed",
      versionNumber: 2,
      trigger: { kind: "manual", branch: "main", commit: "abc", delivery: "pr" },
      failure: null,
      languages: [{ locale: "fr", status: "completed", done: 13, total: 15, failed: 2 }],
      outputs: [{ id: "o-1", type: "github", outcome: completedUndeliveredRun.outputs[0].outcome }],
      pullRequestUrl: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:05:00.000Z",
    });
  });

  it("get reports the pull request a delivered GitHub Output opened", async () => {
    const delivered = {
      ...completedUndeliveredRun,
      outputs: [
        {
          id: "o-1",
          type: "github",
          attempts: 1,
          outcome: {
            status: "delivered",
            trigger: "initial",
            branch: "main",
            method: "pr",
            noChanges: false,
            pullRequest: { number: 7, url: "https://github.com/acme/web/pull/7", outcome: "created" },
          },
        },
      ],
    };
    mockApi([{ method: "GET", path: `/api/workflow-runs/${RUN}`, body: delivered }]);
    const { json } = await workflows("runs", "get", "--id", RUN);
    expect(json.data.pullRequestUrl).toBe("https://github.com/acme/web/pull/7");
  });

  it("get reports the merge request a delivered GitLab Output opened", async () => {
    const delivered = {
      ...completedUndeliveredRun,
      outputs: [
        {
          id: "o-1",
          type: "gitlab",
          attempts: 1,
          outcome: {
            status: "delivered",
            trigger: "initial",
            branch: "main",
            method: "pr",
            noChanges: false,
            pullRequest: { number: 3, url: "https://gitlab.com/acme/web/-/merge_requests/3", outcome: "created" },
          },
        },
      ],
    };
    mockApi([{ method: "GET", path: `/api/workflow-runs/${RUN}`, body: delivered }]);
    const { json } = await workflows("runs", "get", "--id", RUN);
    expect(json.data.pullRequestUrl).toBe("https://gitlab.com/acme/web/-/merge_requests/3");
  });

  it("get --full prints the run as the API answered", async () => {
    mockApi([{ method: "GET", path: `/api/workflow-runs/${RUN}`, body: completedUndeliveredRun }]);
    const { json } = await workflows("runs", "get", "--id", RUN, "--full");
    expect(json.data).toEqual(completedUndeliveredRun);
  });

  it("list summarises each run and keeps the pagination", async () => {
    const pagination = { total: 9, limit: 1, hasMore: true, cursor: "c2" };
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}/runs`, body: { data: [completedUndeliveredRun], pagination } },
    ]);
    const { json } = await workflows("runs", "list", "--workflow-id", WF, "--limit", "1", "--cursor", "c1");
    expect(requests[0].query).toEqual({ limit: "1", cursor: "c1" });
    expect(json.data.pagination).toEqual(pagination);
    expect(json.data.data[0]).toMatchObject({ id: RUN, status: "completed", pullRequestUrl: null });
  });
});

const xmlMapping = { rules: [{ entry: "/resources/string", key: "@name", text: "." }] };

/** A directory holding `res/strings.xml` and `messages.json`, made the working directory. */
function uploadDir() {
  const dir = mkdtempSync(join(tmpdir(), "upload-test-"));
  mkdirSync(join(dir, "res"));
  writeFileSync(join(dir, "res", "strings.xml"), '<resources><string name="hi">Hi</string></resources>');
  writeFileSync(join(dir, "messages.json"), '{"hi":"Hi"}');
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  return dir;
}

describe("workflows upload-setup", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends each file's text with its path, the languages and the XML mapping, and summarises the first run", async () => {
    uploadDir();
    const requests = mockApi([
      {
        method: "POST",
        path: "/api/workflows/setup/upload",
        status: 201,
        body: { workflow: { id: WF, name: "strings" }, run: completedUndeliveredRun },
      },
    ]);
    const { json, exitCode } = await workflows(
      "upload-setup",
      "--files",
      "./res/strings.xml",
      "messages.json",
      "--source-language",
      "en",
      "--target-languages",
      "fr,de",
      "--name",
      "App strings",
      "--xml-mapping",
      JSON.stringify(xmlMapping),
    );
    expect(exitCode).toBe(0);
    expect(requests[0].body).toEqual({
      files: [
        { path: "res/strings.xml", content: '<resources><string name="hi">Hi</string></resources>' },
        { path: "messages.json", content: '{"hi":"Hi"}' },
      ],
      sourceLanguage: "en",
      targetLanguages: ["fr", "de"],
      name: "App strings",
      xmlMapping,
    });
    expect(json.data.workflow).toEqual({ id: WF, name: "strings" });
    expect(json.data.run).toMatchObject({ id: RUN, status: "completed", pullRequestUrl: null });
  });

  it("--publish-only publishes without a run", async () => {
    uploadDir();
    const requests = mockApi([
      { method: "POST", path: "/api/workflows/setup/upload/publish", status: 201, body: { workflow: { id: WF } } },
    ]);
    const { json, exitCode } = await workflows(
      "upload-setup",
      "--files",
      "messages.json",
      "--source-language",
      "en",
      "--target-languages",
      "fr",
      "--publish-only",
    );
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: { workflow: { id: WF } } });
    expect(requests[0].body).toEqual({
      files: [{ path: "messages.json", content: '{"hi":"Hi"}' }],
      sourceLanguage: "en",
      targetLanguages: ["fr"],
    });
  });

  it("names each file a 422 UPLOAD_FILE_PROBLEMS refused, and its problems", async () => {
    uploadDir();
    const details = {
      files: [
        {
          path: "res/strings.xml",
          namespace: "res/strings",
          format: null,
          guessed: false,
          stringCount: null,
          problems: ["unsupported-format"],
        },
        {
          path: "messages.json",
          namespace: "messages",
          format: "json-flat",
          guessed: true,
          stringCount: 1,
          problems: [],
        },
      ],
    };
    mockApi([
      {
        method: "POST",
        path: "/api/workflows/setup/upload",
        status: 422,
        body: {
          code: "UPLOAD_FILE_PROBLEMS",
          message: "Some of these files can’t be translated; `details.files` names each one’s problems",
          statusCode: 422,
          details,
        },
      },
    ]);
    const { json, exitCode } = await workflows(
      "upload-setup",
      "--files",
      "res/strings.xml",
      "messages.json",
      "--source-language",
      "en",
      "--target-languages",
      "fr",
    );
    expect(exitCode).toBe(1);
    expect(json).toEqual({
      error:
        "UPLOAD_FILE_PROBLEMS: Some of these files can’t be translated; `details.files` names each one’s problems: " +
        "res/strings.xml: unsupported-format",
      status: 422,
      code: "UPLOAD_FILE_PROBLEMS",
      details,
    });
  });

  it("refuses a file it can't read, sending nothing", async () => {
    uploadDir();
    const requests = mockApi([]);
    const { json, exitCode } = await workflows(
      "upload-setup",
      "--files",
      "missing.json",
      "--source-language",
      "en",
      "--target-languages",
      "fr",
    );
    expect(exitCode).toBe(1);
    expect(json.error).toBe("Cannot read missing.json");
    expect(requests).toEqual([]);
  });
});

describe("workflows xml-mapping", () => {
  function uploadDetail(config: Record<string, unknown>) {
    return {
      id: WF,
      name: "strings",
      currentVersion: {
        id: "v",
        number: 5,
        definition: { ...definition("github", ["fr"]), input: { id: "in-1", type: "upload", config } },
      },
    };
  }

  it("publishes the current definition with the Upload Input's mapping set, passing baseVersion", async () => {
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: uploadDetail({ other: 1 }) },
      { method: "PUT", path: `/api/workflows/${WF}/definition`, body: { published: true } },
    ]);
    const { json, exitCode } = await workflows("xml-mapping", "--id", WF, "--xml-mapping", JSON.stringify(xmlMapping));
    expect(exitCode).toBe(0);
    expect(json).toEqual({ data: { published: true } });
    const put = requests.find((r) => r.method === "PUT")!;
    expect(put.query).toEqual({ baseVersion: "5" });
    expect(put.body).toEqual({
      ...definition("github", ["fr"]),
      input: { id: "in-1", type: "upload", config: { other: 1, xmlMapping } },
    });
  });

  it("--clear removes the mapping, starting from --base-version", async () => {
    const requests = mockApi([
      {
        method: "GET",
        path: `/api/workflows/${WF}/versions/4`,
        body: { ...uploadDetail({ other: 1, xmlMapping }).currentVersion, number: 4 },
      },
      { method: "PUT", path: `/api/workflows/${WF}/definition`, body: { published: true } },
    ]);
    const { exitCode } = await workflows("xml-mapping", "--id", WF, "--clear", "--base-version", "4");
    expect(exitCode).toBe(0);
    const put = requests.find((r) => r.method === "PUT")!;
    expect(put.query).toEqual({ baseVersion: "4" });
    expect((put.body as { input: unknown }).input).toEqual({ id: "in-1", type: "upload", config: { other: 1 } });
  });

  it("refuses a repository Workflow, publishing nothing", async () => {
    const requests = mockApi([
      { method: "GET", path: `/api/workflows/${WF}`, body: workflowDetail("github", 3, ["fr"]) },
    ]);
    const { json, exitCode } = await workflows("xml-mapping", "--id", WF, "--xml-mapping", JSON.stringify(xmlMapping));
    expect(exitCode).toBe(1);
    expect(json.error).toBe(
      "Only an Upload Workflow takes an XML mapping: a repository Workflow declares it with each xml pattern's options",
    );
    expect(requests.map((r) => r.method)).toEqual(["GET"]);
  });

  it("refuses when the caller may not read the definition, publishing nothing", async () => {
    const hidden = { ...uploadDetail({}), currentVersion: { id: "v", number: 5, definition: null } };
    const requests = mockApi([{ method: "GET", path: `/api/workflows/${WF}`, body: hidden }]);
    const { json, exitCode } = await workflows("xml-mapping", "--id", WF, "--clear");
    expect(exitCode).toBe(1);
    expect(json.error).toBe(
      "This caller may not read the Workflow's definition (workflow.view_definition), so cannot change it",
    );
    expect(requests.map((r) => r.method)).toEqual(["GET"]);
  });

  it("takes exactly one of --xml-mapping and --clear", async () => {
    const requests = mockApi([]);
    const neither = await workflows("xml-mapping", "--id", WF);
    expect(neither.json.error).toBe("Pass exactly one of --xml-mapping and --clear");
    const both = await workflows("xml-mapping", "--id", WF, "--clear", "--xml-mapping", "{}");
    expect(both.json.error).toBe("Pass exactly one of --xml-mapping and --clear");
    expect(requests).toEqual([]);
  });
});
