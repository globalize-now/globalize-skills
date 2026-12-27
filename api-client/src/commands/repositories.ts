import { Command, Option } from "commander";
import type { ApiClient } from "../client.js";
import { apiError } from "../client.js";
import { output, outputError, type OutputOptions } from "../format.js";
import type { PatternInput } from "./patterns.js";

type ClientFactory = () => Promise<ApiClient>;

function parseJsonArrayFlag<T>(flag: string, value: string | undefined): T[] | undefined {
  if (value === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(`Invalid JSON for ${flag}`);
  }
  if (!Array.isArray(parsed)) throw new Error(`${flag} must be a JSON array`);
  return parsed as T[];
}

export async function listRepositories(client: ApiClient, projectId: string) {
  const { data, error, response } = await client.GET("/api/repositories", {
    params: { query: { projectId } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function createRepository(
  client: ApiClient,
  options: {
    projectId: string;
    gitUrl: string;
    provider: "github" | "gitlab";
    branches?: string[];
    patterns?: Pick<PatternInput, "pattern" | "fileFormat" | "options">[];
    /**
     * Per-language on-disk spellings for a pattern's `{locale}` segment, for
     * layouts whose directory names diverge from the BCP-47 language code —
     * Chrome extension `_locales` dirs are underscored (`pt_BR`), the language
     * is `pt-BR`. Each entry names the pattern it applies to.
     */
    pathLocales?: {
      pattern: string;
      locale: string;
      pathLocale: string;
    }[];
    githubInstallationId?: string;
    gitlabConnectionId?: string;
    importMode?: "ignore" | "reviewed" | "translated";
    importScope?: "new_keys_only" | "all_keys";
    detectedFramework?: string | null;
  },
) {
  const { data, error, response } = await client.POST("/api/repositories", {
    body: {
      projectId: options.projectId,
      gitUrl: options.gitUrl,
      provider: options.provider,
      branches: options.branches,
      patterns: options.patterns,
      pathLocales: options.pathLocales,
      githubInstallationId: options.githubInstallationId,
      gitlabConnectionId: options.gitlabConnectionId,
      importMode: options.importMode,
      importScope: options.importScope,
      detectedFramework: options.detectedFramework,
    },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function updateRepository(
  client: ApiClient,
  id: string,
  updates: {
    gitUrl?: string;
    branches?: string[];
    githubInstallationId?: string;
    gitlabConnectionId?: string;
    provider?: "github" | "gitlab";
    importMode?: "ignore" | "reviewed" | "translated";
    importScope?: "new_keys_only" | "all_keys";
    detectedFramework?: string | null;
  },
) {
  const { data, error, response } = await client.PATCH("/api/repositories/{id}", {
    params: { path: { id } },
    body: updates,
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function deleteRepository(client: ApiClient, id: string) {
  const { data, error, response } = await client.DELETE("/api/repositories/{id}", {
    params: { path: { id } },
  });
  if (error) throw apiError(response, error);
  return data ?? { deleted: true };
}

export async function detectRepository(client: ApiClient, id: string) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/detect", {
    params: { path: { id } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function listRepositoryBranches(client: ApiClient, id: string) {
  const { data, error, response } = await client.GET("/api/repositories/{id}/branches", {
    params: { path: { id } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function discoverRepository(client: ApiClient, id: string) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/discover", {
    params: { path: { id } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function translateRepository(
  client: ApiClient,
  id: string,
  options: {
    branch?: string;
    deliveryMode?: "push" | "pr";
  },
) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/translate", {
    params: { path: { id } },
    body: { branch: options.branch, deliveryMode: options.deliveryMode },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export function register(group: Command, getClient: ClientFactory): void {
  group
    .command("list")
    .description("List repositories")
    .requiredOption("--project-id <id>", "Project UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listRepositories(client, cmdOpts.projectId), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("create")
    .description("Create a repository")
    .requiredOption("--project-id <id>", "Project UUID")
    .requiredOption("--git-url <url>", "Git repository URL")
    .addOption(new Option("--provider <provider>", "Git provider").choices(["github", "gitlab"]).makeOptionMandatory())
    .option("--branches <branches...>", "Branches to track")
    .option(
      "--patterns <json>",
      'Patterns as JSON array of {pattern, fileFormat, options?}; xml needs options {"xmlMapping":{...}}',
    )
    .option("--path-locales <json>", "Path-locale overrides as JSON array of {pattern, locale, pathLocale}")
    .option("--github-installation-id <id>", "GitHub App installation ID")
    .option("--gitlab-connection-id <id>", "GitLab connection UUID")
    .addOption(new Option("--import-mode <mode>", "Import mode").choices(["ignore", "reviewed", "translated"]))
    .addOption(new Option("--import-scope <scope>", "Import scope").choices(["new_keys_only", "all_keys"]))
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const body: Parameters<typeof createRepository>[1] = {
          projectId: cmdOpts.projectId,
          gitUrl: cmdOpts.gitUrl,
          provider: cmdOpts.provider,
          branches: cmdOpts.branches,
          patterns: parseJsonArrayFlag("--patterns", cmdOpts.patterns),
          pathLocales: parseJsonArrayFlag("--path-locales", cmdOpts.pathLocales),
          githubInstallationId: cmdOpts.githubInstallationId,
          gitlabConnectionId: cmdOpts.gitlabConnectionId,
          importMode: cmdOpts.importMode,
          importScope: cmdOpts.importScope,
        };
        const client = await getClient();
        output(await createRepository(client, body), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("update")
    .description("Update a repository")
    .requiredOption("--id <id>", "Repository UUID")
    .option("--git-url <url>", "Git repository URL")
    .option("--branches <branches...>", "Branches to track")
    .option("--github-installation-id <id>", "GitHub App installation ID")
    .option("--gitlab-connection-id <id>", "GitLab connection UUID")
    .addOption(new Option("--provider <provider>", "Git provider").choices(["github", "gitlab"]))
    .option("--detected-framework <framework>", "Detected framework")
    .addOption(new Option("--import-mode <mode>", "Import mode").choices(["ignore", "reviewed", "translated"]))
    .addOption(new Option("--import-scope <scope>", "Import scope").choices(["new_keys_only", "all_keys"]))
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        const updates: Record<string, unknown> = {};
        if (cmdOpts.gitUrl !== undefined) updates.gitUrl = cmdOpts.gitUrl;
        if (cmdOpts.branches !== undefined) updates.branches = cmdOpts.branches;
        if (cmdOpts.githubInstallationId !== undefined) updates.githubInstallationId = cmdOpts.githubInstallationId;
        if (cmdOpts.gitlabConnectionId !== undefined) updates.gitlabConnectionId = cmdOpts.gitlabConnectionId;
        if (cmdOpts.provider !== undefined) updates.provider = cmdOpts.provider;
        if (cmdOpts.detectedFramework !== undefined) updates.detectedFramework = cmdOpts.detectedFramework;
        if (cmdOpts.importMode !== undefined) updates.importMode = cmdOpts.importMode;
        if (cmdOpts.importScope !== undefined) updates.importScope = cmdOpts.importScope;
        output(await updateRepository(client, cmdOpts.id, updates), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("delete")
    .description("Delete a repository")
    .requiredOption("--id <id>", "Repository UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await deleteRepository(client, cmdOpts.id), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("detect")
    .description("Detect repository configuration")
    .requiredOption("--id <id>", "Repository UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await detectRepository(client, cmdOpts.id), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("branches")
    .description("List branches from the connected provider")
    .requiredOption("--id <id>", "Repository UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listRepositoryBranches(client, cmdOpts.id), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("discover")
    .description("Discover translation files")
    .requiredOption("--id <id>", "Repository UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await discoverRepository(client, cmdOpts.id), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("translate")
    .description("Trigger on-demand translation")
    .requiredOption("--id <id>", "Repository UUID")
    .option("--branch <branch>", "Branch to translate")
    .addOption(new Option("--delivery-mode <mode>", "Delivery mode").choices(["push", "pr"]))
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(
          await translateRepository(client, cmdOpts.id, {
            branch: cmdOpts.branch,
            deliveryMode: cmdOpts.deliveryMode,
          }),
          opts,
        );
      } catch (e) {
        outputError(e, opts);
      }
    });
}
