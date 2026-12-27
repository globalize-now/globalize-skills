# Upload Workflows

Loaded by `globalize-now-cli-use` when the user wants local files translated without connecting a repository, or works on an Upload Workflow. An Upload Workflow translates the files it is handed; it watches no repository and opens no pull request.

## Set one up

```bash
npx @globalize-now/cli-client workflows upload-setup \
  --files locales/en.json Content/en/strings.xml \
  --source-language en \
  --target-languages de,fr \
  --json
```

- `--files`: one or more paths, read as UTF-8 text. Each is sent under its path relative to the working directory, or its file name when it lies outside it. Globalize picks each file's format from its name and content.
- `--name`: the Workflow's name (default: the first file's name).
- `--xml-mapping '<JSON>'` (or the path of a file holding it): how every `xml` file is read (`references/xml-mapping.md`). Without it no file is read as `xml`, and a custom `.xml` file is refused as `empty`.

This publishes the Workflow **and starts its first run, which spends credits**: confirm the files and languages with the user first. `data.workflow` is the Workflow and `data.run` the run's summary; follow it with `workflows runs get --id <RUN_ID>` (Step 2f). The translated files are downloaded from the run's page in the Globalize web app; the CLI doesn't download them.

`--publish-only` publishes the Workflow without starting a run, and stores no file (`data.workflow` only).

## Refusals

| `code` | Meaning and next step |
|--------|-----------------------|
| `UPLOAD_FILE_PROBLEMS` (422) | Some files can't be translated. The error lists each file's problems, and `details.files` holds the whole review: per file its `path`, the `format` it was read as (`null` for none), `stringCount` and `problems`: `unsupported-format`, `cant-parse`, `empty`, `too-large`, `duplicate-namespace` or `over-file-cap`. Nothing was published. Show the user each problem, drop or fix those files (or fix the XML mapping), and retry. |
| `VALIDATION_ERROR` (400) | A flag value is malformed; the error names each field. |

A file the CLI can't read fails before anything is sent: `Cannot read <path>`.

## Change its XML mapping

```bash
npx @globalize-now/cli-client workflows xml-mapping --id <WORKFLOW_ID> --xml-mapping '<JSON>' --json
npx @globalize-now/cli-client workflows xml-mapping --id <WORKFLOW_ID> --clear --json
```

Pass exactly one of `--xml-mapping` and `--clear`. It publishes the Workflow's next version with nothing else changed, and the next run reads its `xml` files with the new mapping. `--base-version <n>` starts from version `n`: a version published since refuses with `WORKFLOW_BASE_VERSION_STALE` (`details.currentVersion`), so read the Workflow again, confirm with the user, and retry. A repository Workflow is refused (its mapping lives on each `xml` pattern's options), and so is a caller who may not read the Workflow's definition.
