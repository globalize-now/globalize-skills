# MCP flavour of the self-serve skills

The hosted Globalize MCP (`/mcp` on globalize.now) serves skills through the Skills over MCP extension (`io.modelcontextprotocol/skills`). It serves only the skills its own list names (globalize.now ADR 0056), reading `skills/<name>/` from a snapshot of this repo's `main`. The skills `npx skills add` installs can't be served as they are:

- **Scan limits.** Anthropic scans skills served to claude.ai connectors: at most **100 KB per text file, 400 KB per skill, 100 skills per server**. `globalize-guide` is 2 MB.
- **No CLI.** An agent on `/mcp` is already signed in through OAuth. The installed skills install `@globalize-now/cli-client` and sign in again.

So the MCP flavour is a separate set of skills under `skills/`:

| Skill | What it is | Source |
|---|---|---|
| `globalize-mcp-guide` | The orchestrator: `globalize-guide`'s journey with Stage 1.5 as an MCP connection check (`list_projects`) and Stage 4 handed to `globalize-mcp-project-setup`. Holds the orchestrator files and `manifest.json`, not the per-stack references. | `SKILL.md` by hand; the rest **generated** from `globalize-guide` |
| `globalize-mcp-stack-<pack>` | One skill per group of stacks (13), holding that group's `references/languages/…` files. Each manifest entry names its `pack`. | **generated** |
| `globalize-mcp-project-setup` | `globalize-now-project-setup`'s steps on MCP tools: connects GitHub/GitLab, `preview_workflow_setup` → `set_up_workflow`, then the first translation (`start_workflow_run`, or a pull request into the default branch). | `SKILL.md` by hand; `references/local-detection.md` **generated** from `globalize-now-project-setup` |
| `globalize-mcp-visual-context` | `globalize-visual-context` with the Workflow read through `list_workflows` / `get_workflow` instead of the CLI. Offered by `globalize-mcp-guide` §4.5 and standalone `globalize-mcp-project-setup`. | `SKILL.md` by hand |
| `css-i18n` | Shared with the installed set, unchanged. | by hand |

There is no account-setup skill: OAuth already did that.

Every `globalize-mcp-*` skill carries `metadata.internal: "true"`, so `npx skills add globalize-now/globalize-skills` keeps listing and installing only the installed set. None has `allowed-tools`, hooks or scripts — hosts ignore them in MCP-served skills.

## How a served skill finds its files

Each file is a resource, `skill://<skill>/<path>`, read with the MCP resource-read tool. Paths in the files resolve by prefix (stated in `globalize-mcp-guide/SKILL.md` and in every pack's `SKILL.md`):

- `references/languages/…` → the chosen stack's pack, `skill://<pack>/references/languages/…`;
- every other `references/…` path and `manifest.json` → `skill://globalize-mcp-guide/…`.

That rule lets the build copy every reference byte for byte (apart from the rewrites below): no path inside a file is rewritten. The guide's worker prompts carry the rule to subagents in a fixed preamble.

## Building

```bash
node mcp-flavour/build.mjs          # regenerate after changing skills/globalize-guide or config.mjs
node mcp-flavour/build.mjs --check  # CI: fails when a generated file is missing, stale or extra
./evals/verify-mcp-skills.sh        # CI: the check above, plus scan limits, no CLI, frontmatter, skill:// links
```

`config.mjs` holds the pack grouping and the **rewrites**: the few passages of `globalize-guide` that name the CLI, `npx skills add`, or the installed skills, each replaced by its MCP equivalent. A rewrite that stops matching fails the build, so moving that text in `globalize-guide` can't silently ship CLI instructions over MCP; `verify-mcp-skills.sh` also greps every served file for the CLI and `npx skills`.

A pack holds its stacks' manifest references, its language's shared top-level files, and everything those name under `references/languages/` (transitively), so no cross-reference leaves the pack.

## When something changes

- **A `globalize-guide` reference changed** → run the build and commit the result. CI fails on a stale copy.
- **`globalize-guide/SKILL.md`, `globalize-now-project-setup/SKILL.md` or `globalize-visual-context/SKILL.md` changed** → port the change by hand into `globalize-mcp-guide/SKILL.md` / `globalize-mcp-project-setup/SKILL.md` / `globalize-mcp-visual-context/SKILL.md`, with MCP tools in place of CLI commands. No check catches a missed port, so diff the source against the last port when you rebase.
- **A pack goes over 400 KB** → split it in `config.mjs` (each pack is a list of manifest variants), rebuild. `globalize-mcp-stack-webext-lingui` has the least headroom (~390 KB).
- **A new stack** → add its variant to a pack in `config.mjs`; the build refuses a variant in no pack.
- **A new orchestrator step that talks to Globalize** → write the MCP version into `globalize-mcp-guide/SKILL.md`  or add a rewrite. Never call the CLI.
- **Serving it** → globalize.now names the skills in its served list (`SERVED_SKILLS` in `packages/core`): `globalize-mcp-guide`, `globalize-mcp-project-setup`, `globalize-mcp-visual-context`, `css-i18n`, and every `globalize-mcp-stack-*` this build writes. A pack missing from that list makes its stacks stop at §1.11.
