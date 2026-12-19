---
name: globalize-visual-context
description: >-
  Draft or update a repository's Globalize Image map (`docs/visual-context.yml`) from
  screenshots, mockups and character art the developer already has, so Globalize's AI
  translation, AI QA and reviewers see where each string appears. Use when the user
  wants to give Globalize screenshots or images as translation context, map screenshots
  to keys, add character or reference art, or check or clean up an existing Image map.
  Offered by globalize-guide and globalize-now-project-setup once setup is done.
---

# Globalize visual context

This skill writes the **Image map**: the file `docs/visual-context.yml` at the repository root. Every Workflow run reads it at the run's commit, so nothing in Globalize points at it, and it takes effect once it is committed and pushed to the branch the Workflow watches. A rule links keys to images; a **Reference image** (character art, key screens) goes with every string of the source files it applies to. Globalize never writes this file and never opens a pull request with it: the developer reviews the diff and commits it.

Work only from images the developer already has: a folder in the repository, local files, or HTTPS URLs. Never capture screenshots, never run the app to get them.

Run the steps in order. Each ends on a **Done when** line; finish it before starting the next.

## Format

```yaml
# yaml-language-server: $schema=https://app.globalize.now/schemas/visual-context.v1.json
rules:
  - keys: ["checkout.*", "cart.total"]
    files: "apps/shop/locales/en/*.json"
    images:
      - path: docs/visual-context/checkout.png
        caption: Checkout screen; the Pay button is bottom right, about 12 characters wide
      - url: https://cdn.example.com/hud.webp
reference:
  - path: docs/visual-context/mira.png
    caption: Mira, the blacksmith (she/her)
    files: "games/forge/**"
```

- First line: the `$schema` comment above, exactly. Editors validate against it; the run ignores it.
- Top level: `rules:` and `reference:`, both optional lists.
- **Rule**: `keys` (non-empty list), optional `files`, optional `context`, `images` (non-empty list). No other fields.
- **Key**: the key as Globalize reads it from a **source file** (a source-language catalog; see Step 1). An entry is an exact key, or a pattern where `*` matches any run of characters, `.` and `/` included. No other character is special.
- **`files`**: one glob over source file paths, relative to the repository root (`*` stays inside one folder, `**` crosses folders). It limits the rule to keys in those files.
- **`context`**: a PO `msgctxt`. Without it, the rule matches the `msgid` in every context.
- **Image**: exactly one of `path` (relative to the repository root, inside the repository, never under `.git`) or `url` (HTTPS, opens without a login), plus an optional `caption`.
- **Reference image**: `path` or `url`, optional `caption`, optional `files`. No `keys`. Without `files` it applies to every source file.
- Every matching rule applies; a key's images come in file order, duplicates removed. A rule or Reference image that breaks these rules is dropped on its own; a file that doesn't parse or validate as a whole loses every image.

**Limits a run enforces** (past them it drops images and says so; the run itself never fails):

| Limit | Value |
|---|---|
| Image type | PNG, JPEG or WebP, judged by the file's bytes, not its extension |
| Image size | 10 MB and 8000 × 8000 px |
| Images per key | 5, across every rule that matches it |
| Reference images per source file | 20 (the first 20 in file order apply) |
| Images per run | 500 distinct, 1 GB in total |

## Step 1 — Source files and their keys

Find the source-language catalogs, first match wins:

1. `.globalize/globalize-inputs.json` (written by `globalize-guide`): its `patterns[].pattern` with `{locale}` replaced by `sourceLocale` (through `pathLocales` when the pattern has it).
2. The Workflow that translates this repository: `npx @globalize-now/cli-client workflows list --json`, pick the one on this repository, then `workflows get --id <WORKFLOW_ID> --json`; use `currentVersion.definition.input.config.patterns` with `sourceLanguage` the same way. Skip this when the CLI isn't signed in.
3. Otherwise look for catalogs in the working copy and confirm the list with the developer.

Read each source file's keys:

| Format | Key |
|---|---|
| Nested JSON, YAML | Nested names joined with `.` (`checkout.pay.button`). Rails YAML leaves out the locale root (`en:`). |
| Flat JSON, ARB, Chrome `messages.json` | The entry's name |
| PO | The `msgid`. A `msgctxt` goes in the rule's `context`. |
| XLIFF | The unit's `id` |
| Android `strings.xml` | The `name`; a `string-array` item is `name[0]`, `name[1]`, … |
| iOS String Catalog | The catalog's key |
| Fluent | The message id, `id.attribute` for an attribute, `-id` for a term |
| Markdown | Not readable as keys: use `keys: ["*"]` with `files` naming the document |

**Done when** you hold, for every source file, its path and its full list of keys with their source text.

## Step 2 — The existing Image map

When `docs/visual-context.yml` exists, read it in full. Every rule in it is **hand-written**: the developer's, kept with its wording, comments and position. Edit only rules about the images this run works on; add new rules after the existing ones. Edit the file as text, a line at a time; rewriting it through a YAML library drops comments and reorders keys.

Check every hand-written rule against Step 1's keys and collect the **dead** entries: an exact key no source file has, a `*` pattern that matches no key, a `files` glob that matches no source file, a `path` that doesn't exist.

**Done when** you have the list of hand-written rules and their dead entries (or know the file is new).

## Step 3 — Gather and prepare the images

Ask the developer where the images are: a folder in the repository, local files, HTTPS URLs, or a mix. Then, for each image:

- **A local file outside the repository**: copy it into `docs/visual-context/`, with a lowercase, hyphenated name that says what it shows (`checkout-pay.png`). Never overwrite a file already there.
- **A file already in the repository**: keep its path.
- **A URL**: it must be HTTPS and open without a login. Check with `curl -sSL --max-redirs 3 -o /dev/null -w '%{http_code} %{content_type}\n' <url>`: a `200` and an `image/png`, `image/jpeg` or `image/webp` type pass. An intranet or `localhost` address never works: Globalize refuses private addresses.
- **Type and size**: `file --mime-type -b <file>` reads the type from the bytes; read the pixel size with `file`, `sips -g pixelWidth -g pixelHeight` (macOS) or `magick identify -format '%w %h' <file>`. Anything that isn't PNG, JPEG or WebP, is over 10 MB, or is over 8000 px on an edge: offer to convert a copy into `docs/visual-context/` (`sips -s format png <in> --out <out>`, `magick '<in>[0]' <out>.png`; shrink with `sips -Z <px>` or `magick <in> -resize '<px>x<px>>' <out>`), only as far as the limits need. No converter available, or the developer says no → flag the image and leave it out.

**Git LFS**: run `git check-attr filter -- <path>` for each repository image (a planned path works too). `filter: lfs` means the image is tracked by Git LFS. Globalize reads the repository without Git LFS, so such an image reaches the run as a pointer file and can't be used. Warn the developer and offer two ways out: keep these images out of LFS, or host them at HTTPS URLs.

**Done when** every image is a repository path or an HTTPS URL that passes the checks above, or is on a list of flagged images with the reason.

## Step 4 — Match each image to keys

Open each image and read the source-language text visible in it. Search the Step 1 source text for each string. Allow for what rendering does: placeholders filled in (`Hi, {name}` shows as `Hi, Mira`), text upper-cased by styling, line breaks, a truncating `…`. A screenshot of another language: search that language's catalog, then use the same keys.

- **Exact keys** by default: list each key whose text appears in the image.
- **A `*` pattern** only when a whole key prefix belongs to this one screen: every key the pattern matches, in every source file, is shown on this screen or belongs to it. Check that against the key list; one stray key means exact keys.
- **`files`** only when a key exists in more than one source file: name the file (or folder) this screen's strings come from.
- **PO `context`**: when the `msgid` has several `msgctxt` and only one is on this screen, set `context` to it.
- **No match** for a visible text: leave it out and report it. **Several keys** share the text and you can't tell which is shown: ask the developer.
- **Per-key limit**: count each key's images across every rule, hand-written ones included. Past 5, the run drops the rest; keep the most useful 5.

An image whose strings are most of a source file's keys, or that isn't about particular strings (character, item or world art, an overview screen), belongs in `reference:` (Step 5) rather than on many keys: Globalize sends a Reference image once per request and caches it.

**Done when** every image has its keys, is a Reference image candidate, or is on the report as unmatched.

## Step 5 — Reference images and people

For each Reference image candidate, propose a `reference:` entry. Scope it with `files` to the source files whose strings it concerns whenever you can tell; an entry without `files` counts against every source file's cap. Count the Reference images that apply to each source file, hand-written ones included, and warn when any file has more than 20: only the first 20 in file order apply.

**People and characters**: ask the developer who each one is, their role, and the pronouns the translation should use. Take gender from the developer's answer only, never from how someone looks or from their name. Write the answer into the caption: `Mira, the blacksmith (she/her)`. No answer → describe the role and leave pronouns out.

**Done when** every Reference image has an entry, the developer has named every person and character shown, and no source file is over 20 without a warning.

## Step 6 — Captions

Write a caption for every image. It says only what translation needs: what the screen or element is, where the strings sit in it, and any space limit visible in it (a narrow button, a truncated label). Leave out colours, styling and anything a translator wouldn't use.

`Checkout screen; the Pay button is bottom right and fits about 12 characters`

**Done when** every image in the rules you added or edited has a caption.

## Step 7 — Write the file

- New file → start with the `$schema` line. Existing file without it → add it as line 1.
- Add new rules after the hand-written ones. Same image already in a rule → update that rule in place.
- Dead entries from Step 2 → list them for the developer, and remove them only once the developer agrees. A rule left with no keys or no images is removed whole. The order of the rest stays as it was.

**Done when** the file holds every rule and Reference image from Steps 4–6 and the hand-written rules sit in their original order.

## Step 8 — Check

1. **Schema**: download `https://app.globalize.now/schemas/visual-context.v1.json` to a temporary file. When it is JSON, validate:
   `npx --yes -p 'ajv-cli@^5' -p 'ajv-formats@^3' ajv validate --spec=draft7 -c ajv-formats -s <schema file> -d docs/visual-context.yml`
   No Node, or the download isn't JSON → check the file against the Format section by hand and tell the developer the schema check didn't run.
2. **Paths**: every `path` exists, passes Step 3's type and size checks, and isn't LFS-tracked.
3. **Keys**: every exact key exists in a source file (in the rule's `files`, and with its `context` for PO); every `*` pattern matches at least one key.
4. **Globs**: every `files` glob matches at least one source file. List the candidates with `git ls-files -- ':(glob)<glob>'` and keep the source files among them.
5. **Limits**: no key over 5 images, no source file over 20 Reference images.

**Done when** every check passes, or every remaining failure is on the report.

## Step 9 — Hand over

Report:
- The rules and Reference images added or changed, and the images copied or converted.
- Flagged images and why; visible texts with no key; dead entries removed or kept.
- Any LFS warning.

Then tell the developer:
- Review the diff, then commit `docs/visual-context.yml` together with `docs/visual-context/` and push. The next run on the watched branch reads them.
- The first images on strings that are already translated re-translate those strings on the next run, billed as usual. New pixels at the same path or URL re-translate nothing.
- Run this skill again whenever screens change or new screenshots come in.

Leave the commit to the developer unless they ask you to make it.
