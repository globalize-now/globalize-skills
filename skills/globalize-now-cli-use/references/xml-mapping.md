# XML mapping

Loaded by `globalize-now-cli-use` when a Workflow translates `.xml` files that are neither Android `strings.xml` (`android-strings`) nor XLIFF (`xliff-1` / `xliff-2`): game and app string tables with their own schema. Those use the `xml` format, which knows no schema and reads a file only through an **XML mapping**. Without one it reads nothing.

## The mapping

```json
{
  "language": "/root/@lang",
  "rules": [
    { "entry": "/root/text", "key": "@id", "text": "." }
  ]
}
```

- `rules`: 1 to 20. Each rule's `entry` path finds the elements that are entries; its `key` and `text` paths, relative to the entry, find each one's key and text. Optional `note`, `context` and `lengthLimit` paths (relative to the entry too), and `lengthUnit` (`grapheme` or `codepoint`) for the limit.
- `language`: optional path to where the file states its own language; each target file gets its locale written there.
- Paths are a small XPath subset: element steps (`/root/text`), `*` for any element, `//` for any depth, `[@a='v']` / `[@a!='v']` filters, a final `@attribute`, and `.` for the entry itself. `entry` and `language` paths are absolute (from the document root); the others are relative to the entry.
- An element no rule matches is copied through unchanged, so "do not translate" is an entry-path filter such as `/root/text[@translate!='false']`.
- Each language has its own file. A file holding every language at once can't be read as `xml`.

Never write a mapping from a guess about the file. For a repository, let Globalize suggest one; for a local file, read it with the user and confirm each path.

## Suggest and preview one for a repository file

Reads only; nothing is saved.

```bash
npx @globalize-now/cli-client github xml-mapping-preview \
  --installation-id <INSTALLATION_ID> --owner <OWNER> --repo <REPO> \
  --ref <BRANCH> --path <FILE_FROM_REPO_ROOT> --json

npx @globalize-now/cli-client gitlab xml-mapping-preview \
  --connection-id <CONNECTION_ID> --project-id <GITLAB_PROJECT_ID> \
  --ref <BRANCH> --path <FILE_FROM_REPO_ROOT> --json
```

`data.suggestion` is the suggested mapping; it has no `rules` when nothing in the file repeats with a unique key. `data.preview` is what the mapping reads from the file: the first 50 units and any diagnostics (`null` when there is no mapping to read with). Show the user both. To check a mapping they corrected, run it again with `--xml-mapping '<JSON>'` (or the path of a file holding the JSON): the preview then reads with that mapping in place of the suggestion.

## Where it goes

- **A repository Workflow**: on each `xml` pattern, in `options`. Pass it to `workflows preview-setup` and `workflows setup` in `--patterns`:

  ```bash
  --patterns '[{"pattern":"Content/{locale}/strings.xml","format":"xml","options":{"xmlMapping":{"rules":[{"entry":"/root/text","key":"@id","text":"."}]}}}]'
  ```

  An `xml` pattern without one, detected or passed, makes `preview-setup` answer the `no_xml_mapping` need: its `proposed` patterns, each `xml` one with its confirmed mapping added, are the `--patterns` to send back. Mapping paths can hold `'`, so keep that JSON in a file and pass `--patterns "$(cat <FILE>)"`. Changing it on a published Workflow is done in the Globalize web app's Workflow editor.
- **An Upload Workflow**: one mapping reads every `xml` file of every run. Pass it to `workflows upload-setup --xml-mapping`, and replace or remove it with `workflows xml-mapping` (`references/upload-workflows.md`).

## Refusals

| `code` | Meaning and next step |
|--------|-----------------------|
| `VALIDATION_ERROR` (400) | The mapping is malformed, or an `xml` pattern sent to `patterns` or `repositories` has none. The error names each path, e.g. `options.xmlMapping.rules.0.key: Required`. Fix that field and retry. |
| `NOT_FOUND` (404) | The preview can't see the installation, connection, repository, ref or file. Recheck them. |
