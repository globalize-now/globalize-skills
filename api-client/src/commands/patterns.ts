import { Command, Option } from "commander";
import type { ApiClient } from "../client.js";
import { apiError } from "../client.js";
import { output, outputError, type OutputOptions } from "../format.js";
import { FILE_FORMATS, type FileFormat } from "../file-formats.js";
import { parseJsonObjectFlag } from "../json-input.js";
import type { paths } from "../api-types.js";

type ClientFactory = () => Promise<ApiClient>;

/** A pattern as the API creates it: `options` hold what the format can't say, `xml`'s `xmlMapping` included. */
export type PatternInput = NonNullable<
  paths["/api/repositories/{id}/patterns"]["post"]["requestBody"]
>["content"]["application/json"];
export type PatternOptions = NonNullable<PatternInput["options"]>;

const OPTIONS_HELP =
  'Format options as a JSON object or the path of a file holding one, e.g. {"placeholders":["brace"]}; ' +
  'xml requires {"xmlMapping":{"rules":[{"entry","key","text"}]}}';

export async function listPatterns(client: ApiClient, repositoryId: string) {
  const { data, error, response } = await client.GET("/api/repositories/{id}/patterns", {
    params: { path: { id: repositoryId } },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function createPattern(
  client: ApiClient,
  repositoryId: string,
  pattern: string,
  fileFormat: FileFormat,
  position?: number,
  options?: PatternOptions,
) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/patterns", {
    params: { path: { id: repositoryId } },
    body: { pattern, fileFormat, position, options },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function updatePattern(
  client: ApiClient,
  repoId: string,
  patternId: string,
  updates: {
    pattern?: string;
    fileFormat?: FileFormat;
    options?: PatternOptions;
  },
) {
  const { data, error, response } = await client.PATCH("/api/repositories/{repoId}/patterns/{patternId}", {
    params: { path: { repoId, patternId } },
    body: updates,
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function deletePattern(client: ApiClient, repoId: string, patternId: string) {
  const { data, error, response } = await client.DELETE("/api/repositories/{repoId}/patterns/{patternId}", {
    params: { path: { repoId, patternId } },
  });
  if (error) throw apiError(response, error);
  return data ?? { deleted: true };
}

export async function reorderPattern(client: ApiClient, repositoryId: string, patternId: string, position: number) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/patterns/reorder", {
    params: { path: { id: repositoryId } },
    body: { patternId, position },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export async function bulkCreatePatterns(
  client: ApiClient,
  repositoryId: string,
  patterns: Pick<PatternInput, "pattern" | "fileFormat" | "options">[],
) {
  const { data, error, response } = await client.POST("/api/repositories/{id}/patterns/bulk", {
    params: { path: { id: repositoryId } },
    body: { patterns },
  });
  if (error) throw apiError(response, error);
  return data!;
}

/**
 * Set (or clear, with `pathLocale: null`) the on-disk spelling a single language
 * uses inside a pattern's `{locale}` segment. Needed where the platform's BCP-47
 * language code and the filesystem layout disagree — Chrome extension `_locales`
 * directories are underscored (`pt_BR`, `zh_CN`) while the language is `pt-BR`.
 */
export async function setPatternPathLocale(
  client: ApiClient,
  repoId: string,
  patternId: string,
  projectLanguageId: string,
  pathLocale: string | null,
) {
  const { data, error, response } = await client.PUT("/api/repositories/{repoId}/patterns/{patternId}/path-locale", {
    params: { path: { repoId, patternId } },
    body: { projectLanguageId, pathLocale },
  });
  if (error) throw apiError(response, error);
  return data!;
}

export function register(group: Command, getClient: ClientFactory): void {
  group
    .command("list")
    .description("List patterns for a repository")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await listPatterns(client, cmdOpts.repositoryId), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("create")
    .description("Create a pattern")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--pattern <pattern>", "Locale path pattern")
    .addOption(new Option("--file-format <format>", "File format").choices(FILE_FORMATS).makeOptionMandatory())
    .option("--position <n>", "Position", parseInt)
    .option("--options <json|file>", OPTIONS_HELP)
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const options =
          cmdOpts.options === undefined ? undefined : parseJsonObjectFlag("--options", cmdOpts.options as string);
        const client = await getClient();
        output(
          await createPattern(
            client,
            cmdOpts.repositoryId,
            cmdOpts.pattern,
            cmdOpts.fileFormat,
            cmdOpts.position,
            options,
          ),
          opts,
        );
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("update")
    .description("Update a pattern")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--pattern-id <id>", "Pattern UUID")
    .option("--pattern <pattern>", "Locale path pattern")
    .addOption(new Option("--file-format <format>", "File format").choices(FILE_FORMATS))
    .option("--options <json|file>", `${OPTIONS_HELP}. Replaces the pattern's options`)
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const updates: Parameters<typeof updatePattern>[3] = {};
        if (cmdOpts.pattern !== undefined) updates.pattern = cmdOpts.pattern;
        if (cmdOpts.fileFormat !== undefined) updates.fileFormat = cmdOpts.fileFormat;
        if (cmdOpts.options !== undefined)
          updates.options = parseJsonObjectFlag("--options", cmdOpts.options as string);
        const client = await getClient();
        output(await updatePattern(client, cmdOpts.repositoryId, cmdOpts.patternId, updates), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("delete")
    .description("Delete a pattern")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--pattern-id <id>", "Pattern UUID")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await deletePattern(client, cmdOpts.repositoryId, cmdOpts.patternId), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("reorder")
    .description("Reorder a pattern")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--pattern-id <id>", "Pattern UUID")
    .requiredOption("--position <n>", "New position", parseInt)
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        output(await reorderPattern(client, cmdOpts.repositoryId, cmdOpts.patternId, cmdOpts.position), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("bulk")
    .description("Bulk create patterns (skips existing)")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--patterns <json>", "Patterns as JSON array of {pattern, fileFormat, options?}")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        const client = await getClient();
        let patterns: Parameters<typeof bulkCreatePatterns>[2];
        try {
          patterns = JSON.parse(cmdOpts.patterns);
        } catch {
          throw new Error(`Invalid JSON for --patterns: ${cmdOpts.patterns}`);
        }
        output(await bulkCreatePatterns(client, cmdOpts.repositoryId, patterns), opts);
      } catch (e) {
        outputError(e, opts);
      }
    });

  group
    .command("path-locale")
    .description("Set or clear a language's on-disk path spelling for a pattern")
    .requiredOption("--repository-id <id>", "Repository UUID")
    .requiredOption("--pattern-id <id>", "Pattern UUID")
    .requiredOption("--language-id <id>", "Project language UUID (from `languages list`)")
    .option("--path-locale <spelling>", "On-disk spelling, e.g. pt_BR. Omit or pass --clear to remove")
    .option("--clear", "Clear the override and fall back to the language's own code")
    .action(async (cmdOpts, cmd) => {
      const opts: OutputOptions = cmd.optsWithGlobals();
      try {
        if (cmdOpts.clear && cmdOpts.pathLocale !== undefined) {
          throw new Error("Pass either --path-locale or --clear, not both");
        }
        const pathLocale = cmdOpts.clear ? null : (cmdOpts.pathLocale ?? null);
        const client = await getClient();
        output(
          await setPatternPathLocale(client, cmdOpts.repositoryId, cmdOpts.patternId, cmdOpts.languageId, pathLocale),
          opts,
        );
      } catch (e) {
        outputError(e, opts);
      }
    });
}
