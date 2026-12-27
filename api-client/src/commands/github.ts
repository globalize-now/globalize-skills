import chalk from "chalk";
import type { Command } from "commander";
import type { ApiClient } from "../client.js";
import { apiError } from "../client.js";
import { openInBrowser } from "../device-auth.js";
import { output, outputError, type OutputOptions } from "../format.js";
import { xmlMappingPreviewBodyOf } from "../json-input.js";

type ClientFactory = () => Promise<ApiClient>;

export async function startGithubInstall(client: ApiClient) {
  const { data, error, response } = await client.POST("/api/github/cli-install");
  if (error) throw apiError(response, error);
  return data!;
}

export async function pollGithubInstallStatus(client: ApiClient, nonce: string) {
  const { data, error, response } = await client.GET("/api/github/cli-install/status", {
    params: { query: { nonce } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function listGithubInstallations(client: ApiClient) {
  const { data, error, response } = await client.GET("/api/github/installations");
  if (error) throw apiError(response, error);
  return data!;
}

export async function listGithubRepos(client: ApiClient, installationId: string) {
  const { data, error, response } = await client.GET("/api/github/installations/{installationId}/repos", {
    params: { path: { installationId } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function listGithubBranches(client: ApiClient, installationId: string, owner: string, repo: string) {
  const { data, error, response } = await client.GET(
    "/api/github/installations/{installationId}/branches/{owner}/{repo}",
    {
      params: { path: { installationId, owner, repo } },
    },
  );
  if (error) throw apiError(response, error);
  return data!;
}

export async function detectGithubRepo(client: ApiClient, installationId: string, owner: string, repo: string) {
  const { data, error, response } = await client.POST(
    "/api/github/installations/{installationId}/repos/{owner}/{repo}/detect",
    {
      params: { path: { installationId, owner, repo } },
      body: {},
    },
  );
  if (error) throw apiError(response, error);
  return data!;
}

/**
 * Suggests an XML mapping for the repository's file at `ref` and previews the
 * entries it reads; with `xmlMapping`, previews that one in place of the
 * suggestion. Reads only.
 */
export async function previewGithubXmlMapping(
  client: ApiClient,
  installationId: string,
  owner: string,
  repo: string,
  body: { ref: string; path: string; xmlMapping?: Record<string, unknown> },
) {
  const { data, error, response } = await client.POST(
    "/api/github/installations/{installationId}/repos/{owner}/{repo}/xml-mapping-preview",
    { params: { path: { installationId, owner, repo } }, body },
  );
  if (error) throw apiError(response, error);
  return data!;
}

export function register(group: Command, getClient: ClientFactory): void {
  group
    .command("install")
    .description("Install the GitHub App on a GitHub account or organisation")
    .option("--no-wait", "Return the install URL and nonce immediately without polling for completion")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        const result = await startGithubInstall(client);

        if (cmdOpts.wait === false) {
          output(result, opts);
          return;
        }

        console.log(`\nOpening ${chalk.cyan(result.installUrl)} in your browser…`);
        console.log(chalk.dim("If the browser didn't open, visit the URL above manually.\n"));

        openInBrowser(result.installUrl);

        console.log(chalk.dim("Waiting for GitHub App installation to complete…\n"));

        const POLL_INTERVAL = 3000;
        const TIMEOUT = 5 * 60 * 1000;
        const deadline = Date.now() + TIMEOUT;

        for (;;) {
          await sleep(POLL_INTERVAL);

          if (Date.now() > deadline) {
            outputError("Timed out waiting for GitHub App installation.", opts);
            return;
          }

          const status = await pollGithubInstallStatus(client, result.nonce);

          if (status.status === "completed") {
            console.log(chalk.green("GitHub App installed successfully."));
            output(status, opts);
            return;
          }
        }
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("install-status")
    .description("Check the status of a GitHub App installation (single poll)")
    .requiredOption("--nonce <nonce>", "Nonce returned from github install --no-wait")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        const status = await pollGithubInstallStatus(client, cmdOpts.nonce);
        output(status, opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("installations")
    .description("List GitHub App installations")
    .action(async (_cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listGithubInstallations(client), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("repos")
    .description("List repositories from a GitHub App installation")
    .requiredOption("--installation-id <id>", "GitHub installation ID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listGithubRepos(client, cmdOpts.installationId), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("branches")
    .description("List branches for a GitHub repository")
    .requiredOption("--installation-id <id>", "GitHub installation ID")
    .requiredOption("--owner <owner>", "Repository owner")
    .requiredOption("--repo <repo>", "Repository name")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listGithubBranches(client, cmdOpts.installationId, cmdOpts.owner, cmdOpts.repo), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("detect")
    .description("Detect i18n structure in a GitHub repository")
    .requiredOption("--installation-id <id>", "GitHub installation ID")
    .requiredOption("--owner <owner>", "Repository owner")
    .requiredOption("--repo <repo>", "Repository name")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await detectGithubRepo(client, cmdOpts.installationId, cmdOpts.owner, cmdOpts.repo), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("xml-mapping-preview")
    .description(
      "Suggest an XML mapping for a repository file and preview what it reads, or preview --xml-mapping instead. Reads only",
    )
    .requiredOption("--installation-id <id>", "GitHub installation ID")
    .requiredOption("--owner <owner>", "Repository owner")
    .requiredOption("--repo <repo>", "Repository name")
    .requiredOption("--ref <ref>", "Branch, tag or commit")
    .requiredOption("--path <path>", "The xml file, from the repository root")
    .option("--xml-mapping <json|file>", "A mapping to preview in place of the suggestion, as JSON or a file")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const body = xmlMappingPreviewBodyOf(cmdOpts);
        const client = await getClient();
        output(await previewGithubXmlMapping(client, cmdOpts.installationId, cmdOpts.owner, cmdOpts.repo, body), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
