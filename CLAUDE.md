# Globalization Skills

Agent skills for localizing software projects. Currently targeting Claude Code and the Lovable agent, with plans to support more agents.

## Repository Structure

Skills live as flat top-level directories under `skills/`. Each skill is a self-contained directory following the [Agent Skills](https://github.com/vercel-labs/skills) open standard.

```
skills/
  <skill-name>/
    SKILL.md             # Main skill file with frontmatter (required)
    metadata.json        # Skill metadata for npx skills (optional)
    references/          # Supporting guides loaded by the skill (optional)
    scripts/             # Helper scripts (optional)
```

Skills currently in this repo:

- `skills/globalize-guide/` — orchestrator for the full i18n journey (detect → setup → convert → connect Globalize: account sign-in upfront, Workflow + first translation at the end)
- `skills/globalize-now-account-setup/` — install + authenticate the Globalize CLI (account sign-in)
- `skills/globalize-now-project-setup/` — set up a Globalize Workflow for a GitHub or `gitlab.com` repo (preview → confirm), start the first translation when orchestrated; a repo a (deprecated) Project already holds stops with a pointer to move it to a Workflow; stops without sign-in when there's no GitHub or gitlab.com remote (assumes account-setup is done)
- `skills/globalize-now-cli-use/` — manage existing Globalize translation resources
- `skills/globalize-visual-context/` — draft or update a repository's Image map (`docs/visual-context.yml`) from screenshots and art the developer already has; offered by `globalize-guide` and `globalize-now-project-setup` once setup is done
- `skills/css-i18n/` — audit and convert CSS to logical properties for RTL support
- `skills/lovable-i18n/` — single-file i18n skill for the Lovable.dev agent (Lingui + PO, both Lovable stacks, AGENTS.md coding rules, CI extraction, Globalize connect) — experimental
- **MCP flavour** — what the hosted Globalize MCP (`/mcp`) serves over the Skills extension; no CLI, within Anthropic's scan limits. `skills/globalize-mcp-guide/` (orchestrator), `skills/globalize-mcp-stack-*/` (13 per-stack reference packs), `skills/globalize-mcp-project-setup/` (Workflow setup on MCP tools), `skills/globalize-mcp-visual-context/` (the Image map skill), plus `css-i18n`. Mostly **generated** from `globalize-guide` by `mcp-flavour/build.mjs` — read `mcp-flavour/README.md` before editing any of them.

## Conventions

- **Flat skill directories**: Each skill is exactly one level deep under `skills/`. Skill name = directory name = `name:` field in `SKILL.md` frontmatter, all lowercase-with-hyphens.
- **SKILL.md size budget — 40 KB, enforced in CI** (`evals/verify-skill-size.sh`, `.github/workflows/skill-checks.yml`). Harnesses truncate the Skill tool's output (opencode cut the old 159 KB `globalize-guide` SKILL.md at ~50 KB, and the agent improvised everything after it). SKILL.md is the map: phase table and how to load references in the first 5 KB; per-language tables, worker prompts and formats live in `references/` and load on demand. `globalize-guide`'s orchestrator procedures live in `references/orchestrator/`. Only `lovable-i18n` (single-file by platform requirement) is exempt.
- **MCP flavour stays generated and inside the scan limits — enforced in CI** (`evals/verify-mcp-skills.sh`): 100 KB per file, 400 KB per skill, no Globalize CLI, no `npx skills add`, no `allowed-tools`/hooks/scripts. After changing anything in `globalize-guide`, run `node mcp-flavour/build.mjs` and commit the regenerated files; never hand-edit a generated file (only `globalize-mcp-guide/SKILL.md`, `globalize-mcp-project-setup/SKILL.md` and `globalize-mcp-visual-context/SKILL.md` are hand-written — port changes to `globalize-guide/SKILL.md`, `globalize-now-project-setup/SKILL.md` and `globalize-visual-context/SKILL.md` into them by hand). Every `globalize-mcp-*` skill carries `metadata.internal: "true"` so `npx skills add` keeps installing only the installed set.
- **`plan.md` is the run's only checklist**: `globalize-guide` tracks progress in `.globalize/plan.md`, not in a second file (rules: `references/orchestrator/checklist.md`; finished-run check: `evals/verify-plan-tracking.sh`). A new plan step or worker prompt has to fit those rules.
- **Self-contained**: Each skill directory has everything it needs. No shared abstractions between skills. Duplication is acceptable.
- **SKILL.md frontmatter**: Required fields are `name` and `description`. Description explains when the skill should trigger.
- **References live inside the skill**: Variant-specific instructions, manifest files, and other supporting docs go in `<skill>/references/`. Internal nesting inside `references/` is unconstrained — organize by stack, language, framework, etc. as the skill needs.
- **Detection-first**: Skills that modify projects should detect the target's framework, compiler, router, language, and package manager before taking action.
- **Existing i18n is a choice, not an overwrite**: when detection finds any i18n signal (a dependency, config, catalogs, usage, a switcher or locale routing), `globalize-guide` §1.2b asks whether to connect the catalogs as they are, keep the library and fill the gaps, or redo the setup. Only the last one may move or delete files, and it is never a default (`references/orchestrator/existing-i18n.md`; check: `evals/verify-existing-i18n.sh`). A new setup reference step that moves, renames or deletes files must be gated the same way.
- **Pin installs to a major**: Every package install a skill emits must specify a SemVer-major caret range (`pkg@^N`, or `pkg@^0.M` for pre-1.0). This applies to `npm install` / `yarn add` / `pnpm add` / `bun add`, every package name in `manifest.json`, every `npx <pkg>@^N <args>` invocation (unpinned `npx` always fetches latest), and any `npx create-*` scaffold call. Wrap pinned package strings in single quotes in shell snippets (`'pkg@^N'`) so zsh's `EXTENDED_GLOB` doesn't eat the caret. Update the pin deliberately when bumping the skill's supported major. Exceptions: (1) when a build-tool-coupled exact pin is required (e.g. `@lingui/swc-plugin` to match Next.js `swc_core`), document the override in the skill's troubleshooting prose; (2) packages whose cadence the user manages deliberately and intentionally leaves uncapped — currently `@globalize-now/cli-client` (pre-1.0; the user's own CLI).

## Installing a Skill

Skills can be installed via the [`npx skills`](https://github.com/vercel-labs/skills) CLI:

```bash
# Install a single skill into the current project
npx skills add globalize-now/globalize-skills --skill globalize-guide -a claude-code

# Or install all skills from this repo
npx skills add globalize-now/globalize-skills -a claude-code
```

Manual install also works — copy the skill directory directly:

```bash
cp -r skills/globalize-guide /path/to/project/.claude/skills/globalize-guide
```

## Delivery Mechanisms

Not every skill should be delivered the same way. Claude Code's router only consults skills for specialized, multi-step tasks — it doesn't pull in a skill mid-edit for routine code changes. This means skills split into two delivery tracks:

- **Routed skills** — invoked on demand (setup, convert, orchestration). Live in `.claude/skills/<name>/` and rely on a discriminating `description` to trigger. Examples: `globalize-guide`, `globalize-now-account-setup`, `globalize-now-project-setup`.

- **Passive-rule skills** — continuous coding guidelines that should apply to every edit in a project (macro wrapping, plural handling, CSS logical properties). These don't trigger reliably via the router, so an installer skill writes them into the target project and points the project's agent-instruction files at them. The current approach is a **generated artifact**, not an import of a shipped generic file: a library ships one `rules.template.md` covering every configuration it supports, using `<!-- if: key == "value" -->` conditional blocks and `<<placeholder>>` substitution (format spec: `skills/globalize-guide/references/rules-template-format.md`). Setup renders it against the project's real values and writes `.agents/globalize-rules.md` into the target repo (committed).

  **The path is agent-neutral, and two bridges point at it**, because no single mechanism reaches every agent:

  ```
  CLAUDE.md   @.agents/globalize-rules.md          # Claude Code — a real import, always loads
  AGENTS.md   "read .agents/globalize-rules.md"    # Codex CLI, Cursor, Copilot, Gemini, Aider, Cline
  ```

  `AGENTS.md` has no import syntax, so that side is a pointer the agent chooses to follow rather than a guaranteed load — knowingly best-effort. Inlining a second copy of the rules would guarantee loading at the cost of two copies that drift, which is a worse trade. Both bridges are written by the core `install_coding_rules` step, which creates either file if absent; neither is a §1.10 opt-in, though guided mode still confirms each edit. Setup also migrates projects off the original `.claude/globalize-rules.md` layout, removing both the old file and its import.

  Rendering rather than importing a generic file matters because the imported file sits in every session's context forever: branches that don't apply are pure cost, and a path or locale asserted as fact but resolved differently by setup is worse than cost.

  **Setup also generates a formatters module into the target project**, and the rules file points at it. The core `generate_format_helpers` step runs immediately *before* `generate_coding_rules` and writes one small file — `format.ts`, `FormatHelper`, `Formatters.kt`, `Formatters.swift` depending on the stack — exposing the same ten locale-aware value concepts everywhere (`money`, `number`, `percent`, `compact`, `unit`, `date`, `time`, `dateTime`, `relativeTime`, `list`) behind a single `formatLocale()` seam. It records `{ specifier, path, surface, defaultCurrency, currencySource }` in `.globalize/format-module.json`, and that `specifier` is what the template's `<<formatModule>>` placeholder resolves to. The ordering is load-bearing: rules that name an import path for a module that does not exist yet are worse than no rules, so `generate_coding_rules` fails closed when the JSON is absent. `evals/verify-format-helpers.sh` checks the template/setup pairs, and `--project` checks a generated module in place.

  **The module is ordinary project code the user owns — the rules file is not.** `.agents/globalize-rules.md` carries a generated-file header and is regenerated and overwritten on every run; hand edits to it are lost by design, which is why it says to put project rules elsewhere. The formatters module is the opposite: it is source the project imports, calls, and edits — a re-run *adds* the ten-function surface to whatever is already there (or writes a differently-named file beside it) rather than replacing hand edits. Never treat it as regenerable guidance.

  **The generated file must stay self-contained** — it never references the skill's own directory, so **the user can delete the `globalize-guide` skill once setup is done and the rules keep working.** Setup is a one-time twenty-four-stack orchestrator; there's no reason for it to live in the repo forever. The original track could not offer this: its import pointed *into* the skill directory, so removing the skill left a dangling `@` reference in every future session. `evals/verify-rules-template.sh` enforces the invariant — a template body may not contain `.claude/`, a `references/` path, or the literal `globalize-guide`.

  **All 24 stack variants are on this track.** Every manifest entry carries `references.rulesTemplate`; `references.code` and the per-library generic `code.md` files no longer exist. There is no fallback — if rendering can't resolve a value, guided mode asks the user and unguided installs nothing, because wrong rules are worse than no rules. Nine templates cover the twenty-four variants, and each one declares `formatModule` in its `values:` and points its formatting rules at the module `generate_format_helpers` emitted: `lingui` (its `appTarget` condition also covers the two browser-extension Lingui variants), `next-intl`, `vue-i18n`, `paraglide` (PO and ICU-JSON in one template), `rails`, `string-catalog` (iOS), `android-strings`, `webext-native` (browser extensions on `chrome.i18n`), `angular-localize` (Angular ± Ionic ± Capacitor on `@angular/localize`). Seven of the nine wire every one of the ten functions through `formatLocale()`; `next-intl` and `vue-i18n` delegate to the library's own formatter for the concepts it owns, so the seam is partial there — both templates state which functions bypass it and what changing it would actually require. `css-i18n` is still a separate skill and is not on this track.

- **Platform-bundled single-file skills** — skills written for a non-Claude-Code agent platform (currently Lovable), where everything must live in one `SKILL.md`. Routed delivery is the platform's own skill matching, and passive rules are delivered by having the skill write them into the target project's repo-root `AGENTS.md` (which the platform always reads) instead of `@import`. Example: `lovable-i18n`.

When creating a new skill, decide up front which track it belongs on — and if it's passive-rule, author a `rules.template.md` and have an installer skill render it into `.agents/globalize-rules.md` plus both bridges. Do not ship a generic always-on rules file; that track is gone.
