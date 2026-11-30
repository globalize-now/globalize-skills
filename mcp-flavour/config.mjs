// What `build.mjs` generates. Read mcp-flavour/README.md first.
//
// The MCP flavour is the self-serve skill set the hosted Globalize MCP (`/mcp`) serves over the
// Skills extension. It is built from `skills/globalize-guide` so there is one source of truth:
//
// - `globalize-mcp-guide` — the orchestrator. Its SKILL.md and the files in `handwritten` are
//   edited in place; everything else in it is copied from globalize-guide by the build.
// - `globalize-mcp-stack-<pack>` — one skill per group of stacks, holding that group's
//   `references/languages/…` files. Fully generated. Grouped so every skill stays under the
//   400 KB scan limit; `evals/verify-mcp-skills.sh` fails when one doesn't.
// - `globalize-mcp-project-setup`: SKILL.md by hand; `projectSetup.copy` below is generated.
// - `css-i18n` is not touched by the build.

export const SOURCE = 'skills/globalize-guide'
export const GUIDE = 'globalize-mcp-guide'
export const PACK_PREFIX = 'globalize-mcp-stack-'

export const guide = {
  // Copied from SOURCE (with the rewrites below applied). `manifest.json` and
  // `manifest.schema.json` are generated separately: each stack gains its `pack`.
  copy: ['references/rules-template-format.md', 'references/orchestrator/*.md'],
  // Owned by hand in skills/globalize-mcp-guide/. Never written or deleted by the build.
  handwritten: ['SKILL.md'],
}

// pack suffix → { title, stacks: manifest variants }. Every manifest variant is in exactly one pack.
export const packs = {
  nextjs: {
    title: 'Next.js (App Router and Pages Router; next-intl and Lingui)',
    stacks: ['nextjs-app-router-lingui', 'nextjs-app-router-next-intl', 'nextjs-pages-router-next-intl'],
  },
  'vite-react': { title: 'Vite + React (Lingui, Babel or SWC)', stacks: ['vite-swc-lingui', 'vite-babel-lingui'] },
  'tanstack-start': {
    title: 'TanStack Start (Lingui, Babel or SWC)',
    stacks: ['tanstack-start-babel-lingui', 'tanstack-start-swc-lingui'],
  },
  remix: { title: 'Remix v2 (Lingui, Babel or SWC)', stacks: ['remix-babel-lingui', 'remix-swc-lingui'] },
  'react-router': {
    title: 'React Router framework mode (Lingui, Babel or SWC)',
    stacks: ['react-router-framework-babel-lingui', 'react-router-framework-swc-lingui'],
  },
  vue: { title: 'Vue: Vite, Nuxt and Quasar (vue-i18n)', stacks: ['vite-vue-i18n', 'nuxt-vue-i18n', 'quasar-vue-i18n'] },
  angular: { title: 'Angular, Ionic Angular, Capacitor (@angular/localize)', stacks: ['angular-localize'] },
  sveltekit: { title: 'SvelteKit (Paraglide JS)', stacks: ['sveltekit-paraglide'] },
  'webext-native': { title: 'Browser extensions on chrome.i18n (_locales)', stacks: ['webext-native-messages'] },
  'webext-lingui': {
    title: 'Browser extensions with React + Lingui',
    stacks: ['webext-babel-lingui', 'webext-swc-lingui'],
  },
  rails: { title: 'Ruby on Rails (I18n + YAML)', stacks: ['rails-yaml'] },
  android: { title: 'Native Android (strings.xml)', stacks: ['android-strings'] },
  ios: {
    title: 'iOS / Swift (String Catalogs)',
    stacks: ['ios-swiftui-string-catalog', 'ios-uikit-string-catalog', 'ios-spm-string-catalog'],
  },
}

// Edits applied to every copied file, in order. `files` limits a rule to source paths that
// contain one of the strings; absent = every copied file. A rule that matches nothing fails the
// build, so a change to globalize-guide that moves the text is caught instead of silently
// shipping CLI instructions over MCP.
const ws = String.raw`\s+`
export const rewrites = [
  // The installed skill's "template missing → reinstall with npx skills add" fix.
  {
    pattern: new RegExp(
      String.raw`the \`globalize-guide\` skill is not installed in` + ws + 'their project and' + ws +
        String.raw`stop this step\. The fix is to reinstall it` + ws +
        String.raw`\(\`npx skills add globalize-now/globalize-skills --skill globalize-guide -a claude-code\`\)\.`,
      'g',
    ),
    replace:
      'the stack pack the Globalize MCP server served is missing this file, and stop this step. The fix is to ' +
      'reconnect the Globalize MCP server and re-run (report it to Globalize if the file is still missing).',
    min: 9,
  },
  { pattern: /with the reinstall command shown above/g, replace: 'with that fix', min: 7 },
  { pattern: new RegExp('with' + ws + 'the reinstall' + ws + 'command', 'g'), replace: 'with that fix', min: 2 },
  {
    files: ['references/rules-template-format.md'],
    pattern: /the installed skill is stale or damaged: stop and tell the user to reinstall rather/,
    replace: 'the served skill is stale or damaged: stop and tell the user to reconnect the Globalize MCP server rather',
  },
  // Standalone "connect Globalize next" pointers in the per-stack setup references: drop the
  // sign-in clause; the global rule below renames the skill.
  {
    pattern: new RegExp(String.raw` \(sign in` + ws + String.raw`first via` + ws + String.raw`\`globalize-now-account-setup\`\)`, 'g'),
    replace: '',
    min: 3,
  },
  {
    pattern: / \(it points you at `globalize-now-account-setup` first if you're not signed in\)/,
    replace: '',
  },
  {
    files: ['vue-i18n/convert.shared.md'],
    pattern:
      /If you're not signed in yet, run `globalize-now-account-setup` \(install the CLI \+ authenticate\), then `globalize-now-project-setup` to set up the Workflow for this repo\./,
    replace:
      'The `globalize-mcp-project-setup` skill sets up the Workflow for this repo through the Globalize MCP tools — no CLI, no separate sign-in.',
  },
  {
    files: ['vue-i18n/convert.shared.md'],
    pattern:
      /If yes, invoke `globalize-now-account-setup` first \(skip if already signed in\), then `globalize-now-project-setup` via the Skill tool\./,
    replace:
      'If yes, invoke `globalize-mcp-project-setup` via the Skill tool (or read `skill://globalize-mcp-project-setup/SKILL.md` with the MCP resource reader and follow it).',
  },
  // plan.md skeleton: Phase 1.5 is a connection check, not a CLI sign-in.
  {
    files: ['orchestrator/plan-format.md'],
    pattern:
      /## Phase 1\.5 — Globalize account\nOrchestrator-owned steps \(main thread, delegated to `globalize-now-account-setup`\):\n- \[ \] delegate_account_setup[^\n]*\n  - \[ \] install the Globalize CLI\n  - \[ \] sign in\n  - \[ \] verify auth\n  - \[ \] record the org in decisions\.md/,
    replace:
      '## Phase 1.5 — Globalize connection\nOrchestrator-owned steps (main thread; no CLI, no sign-in — the MCP connection is already authenticated):\n- [ ] check_globalize_mcp   <!-- one cheap read-only call, `list_projects`, on the Globalize MCP server -->\n  - [ ] record the connection in decisions.md',
  },
  {
    files: ['orchestrator/plan-format.md'],
    pattern: /the last two delegated to `globalize-now-project-setup`\)/,
    replace: 'the last two delegated to `globalize-mcp-project-setup`, which uses only Globalize MCP tools)',
  },
  {
    files: ['orchestrator/plan-format.md'],
    pattern: /- Authenticated org: `\{org\}`   <!-- recorded after Phase 1\.5 sign-in completes -->/,
    replace: '- Globalize MCP: connected   <!-- recorded after the Phase 1.5 check -->',
  },
  {
    files: ['orchestrator/plan-format.md'],
    pattern: /the Phase 1\.5 section \(when signed out\)/,
    replace: 'the Phase 1.5 section',
  },
  // Every remaining pointer at the installed project skill.
  { pattern: /globalize-now-project-setup/g, replace: 'globalize-mcp-project-setup', min: 4 },
  // Last: the orchestrator's own name, wherever prose still says it.
  { pattern: /globalize-guide/g, replace: GUIDE, min: 10 },
]

// globalize-mcp-project-setup is hand-written apart from these files, copied from the installed
// project skill with its own rewrites (each must match at least `min` times, default 1).
export const projectSetup = {
  source: 'skills/globalize-now-project-setup',
  name: 'globalize-mcp-project-setup',
  copy: ['references/local-detection.md'],
  rewrites: [
    { pattern: /globalize-now-project-setup/g, replace: 'globalize-mcp-project-setup' },
    { pattern: /Workflow setup's `--patterns`/, replace: "Workflow setup's `patterns` argument" },
    { pattern: /globalize-guide/g, replace: GUIDE },
  ],
}
