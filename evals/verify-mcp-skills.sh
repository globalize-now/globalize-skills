#!/bin/bash
set -uo pipefail

# Usage: ./evals/verify-mcp-skills.sh
#
# Static check (no model, no network) of the MCP flavour: the skills the hosted Globalize MCP
# (`/mcp`) serves over the Skills extension. See mcp-flavour/README.md.
#
# Why: Globalize is listed in the claude.ai Directory, so Anthropic scans the skills it serves
# and refuses any over 100 KB per text file or 400 KB per skill (100 skills per server). And an
# agent on /mcp is already signed in through OAuth, so a served skill must never send it to the
# Globalize CLI or to `npx skills add`.
#
# Checks, over css-i18n and every skills/globalize-mcp-*:
#   1. Generated files are up to date with skills/globalize-guide (mcp-flavour/build.mjs --check).
#   2. Scan limits: every file ≤ 100,000 bytes, every skill ≤ 400,000 bytes, ≤ 100 skills.
#      Decimal KB on purpose — the stricter reading of "100 KB".
#   3. Only text files (.md, .json); no scripts/ directory, no executable file.
#   4. SKILL.md frontmatter: name = directory name, a description, no allowed-tools, no hooks.
#      The globalize-mcp-* skills carry metadata.internal so `npx skills add` keeps hiding them.
#   5. No Globalize CLI, no `npx skills`, no installed-skill names.
#   6. Every skill://<name>/<path> named in a served file resolves to a served file.
#   7. The hand-offs: the guide checks the connection with list_projects and delegates to
#      globalize-mcp-project-setup, which works only through the Workflow MCP tools.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILLS="$REPO_ROOT/skills"

FILE_LIMIT=100000
SKILL_LIMIT=400000
SKILL_COUNT_LIMIT=100

PASS=0
FAIL=0
pass() { echo "  PASS: $1"; PASS=$((PASS + 1)); }
fail() { echo "  FAIL: $1"; FAIL=$((FAIL + 1)); }

MCP_SKILLS=(css-i18n)
for d in "$SKILLS"/globalize-mcp-*/; do MCP_SKILLS+=("$(basename "$d")"); done

echo "--- 1. Generated files are up to date ---"
if out="$(node "$REPO_ROOT/mcp-flavour/build.mjs" --check 2>&1)"; then
  pass "${out#  PASS: }"
else
  printf '%s\n' "$out"
  fail "mcp-flavour/build.mjs --check — run: node mcp-flavour/build.mjs"
fi

echo ""
echo "--- 2. Scan limits (file ≤ $FILE_LIMIT B, skill ≤ $SKILL_LIMIT B, ≤ $SKILL_COUNT_LIMIT skills) ---"
if [ "${#MCP_SKILLS[@]}" -le "$SKILL_COUNT_LIMIT" ]; then
  pass "${#MCP_SKILLS[@]} MCP-flavour skills"
else
  fail "${#MCP_SKILLS[@]} MCP-flavour skills > $SKILL_COUNT_LIMIT"
fi
for name in "${MCP_SKILLS[@]}"; do
  dir="$SKILLS/$name"
  total=0
  big=0
  while IFS= read -r f; do
    size=$(wc -c < "$f" | tr -d ' ')
    total=$((total + size))
    if [ "$size" -gt "$FILE_LIMIT" ]; then
      fail "$name: ${f#"$dir/"} is $size bytes > $FILE_LIMIT"
      big=1
    fi
  done < <(find "$dir" -type f)
  if [ "$total" -le "$SKILL_LIMIT" ]; then
    [ "$big" -eq 0 ] && pass "$name: $total bytes"
  else
    fail "$name: $total bytes > $SKILL_LIMIT — split its pack in mcp-flavour/config.mjs"
  fi
done

echo ""
echo "--- 3. Text files only, no scripts ---"
for name in "${MCP_SKILLS[@]}"; do
  dir="$SKILLS/$name"
  bad="$(find "$dir" -type f ! -name '*.md' ! -name '*.json')"
  [ -n "$bad" ] && fail "$name holds files other than .md/.json: $(echo "$bad" | sed "s|$dir/||" | tr '\n' ' ')"
  [ -d "$dir/scripts" ] && fail "$name has a scripts/ directory — hosts ignore scripts in MCP-served skills"
  exe="$(find "$dir" -type f -perm -u+x)"
  [ -n "$exe" ] && fail "$name has executable files: $(echo "$exe" | sed "s|$dir/||" | tr '\n' ' ')"
  [ -z "$bad" ] && [ ! -d "$dir/scripts" ] && [ -z "$exe" ] && pass "$name: text files only"
done

echo ""
echo "--- 4. SKILL.md frontmatter ---"
for name in "${MCP_SKILLS[@]}"; do
  fm="$(awk 'NR==1 && $0!="---"{exit} NR>1 && $0=="---"{exit} NR>1{print}' "$SKILLS/$name/SKILL.md")"
  ok=1
  printf '%s\n' "$fm" | grep -qx "name: $name" || { fail "$name: frontmatter name is not '$name'"; ok=0; }
  printf '%s\n' "$fm" | grep -q '^description:' || { fail "$name: no description"; ok=0; }
  printf '%s\n' "$fm" | grep -qE '^(allowed-tools|hooks):' && { fail "$name: declares allowed-tools or hooks — hosts ignore them in MCP-served skills"; ok=0; }
  if [ "$name" != css-i18n ]; then
    printf '%s\n' "$fm" | grep -qE '^  internal: "?true"?$' || { fail "$name: no metadata.internal — npx skills add would list it"; ok=0; }
  fi
  [ "$ok" -eq 1 ] && pass "$name"
done

echo ""
echo "--- 5. No Globalize CLI, no npx skills, no installed-skill names ---"
FORBIDDEN='cli-client|npx skills|@globalize-now/cli|globalize-now-account-setup|globalize-now-project-setup|globalize-now-cli-use|globali[sz]e-now-cli|globalize auth'
for name in "${MCP_SKILLS[@]}"; do
  hits="$(grep -rnE "$FORBIDDEN" "$SKILLS/$name" | sed "s|$SKILLS/||")"
  if [ -n "$hits" ]; then
    fail "$name names the CLI or the installed skills:"
    printf '%s\n' "$hits" | head -5 | sed 's/^/        /'
  else
    pass "$name"
  fi
done

echo ""
echo "--- 6. skill:// URIs resolve ---"
MISSING=0
while IFS= read -r uri; do
  rest="${uri#skill://}"
  name="${rest%%/*}"
  rel="${rest#*/}"
  case "$rel" in *'<'*|*'{'*|*'…'*|'') continue ;; esac   # templates such as skill://<pack>/…
  if [ ! -f "$SKILLS/$name/$rel" ] || [[ ! " ${MCP_SKILLS[*]} " == *" $name "* ]]; then
    fail "named but not served: $uri"
    MISSING=$((MISSING + 1))
  fi
done < <(for n in "${MCP_SKILLS[@]}"; do grep -rhoE 'skill://[A-Za-z0-9_.<>{}…/-]+' "$SKILLS/$n"; done | sed 's/[.,)]*$//' | sort -u)
[ "$MISSING" -eq 0 ] && pass "every concrete skill:// URI names a served file"

# Every path a guide manifest entry names is in that entry's pack.
if out="$(node -e '
  const fs = require("fs"), path = require("path"), skills = process.argv[1]
  const m = JSON.parse(fs.readFileSync(path.join(skills, "globalize-mcp-guide/manifest.json"), "utf8"))
  const bad = []
  for (const s of m.stacks) {
    const r = s.references
    const refs = [...(r.setup ?? []), ...(r.convert ?? []), ...(r.rulesTemplate ?? []), ...Object.values(r.optional ?? {}).flat()]
    if (!s.pack) bad.push(`${s.variant}: no pack`)
    for (const ref of refs) if (!fs.existsSync(path.join(skills, s.pack ?? "", ref))) bad.push(`${s.variant}: ${ref} is not in ${s.pack}`)
  }
  if (bad.length) { console.log(bad.join("\n")); process.exit(1) }
' "$SKILLS" 2>&1)"; then
  pass "every manifest reference resolves inside its stack's pack"
else
  printf '%s\n' "$out" | sed 's/^/        /'
  fail "manifest references that their pack does not hold"
fi

echo ""
echo "--- 7. Hand-offs ---"
GUIDE="$SKILLS/globalize-mcp-guide/SKILL.md"
PROJECT="$SKILLS/globalize-mcp-project-setup/SKILL.md"
grep -q '`list_projects`' "$GUIDE" && pass "guide §1.5 checks the connection with list_projects" || fail "guide never calls list_projects"
grep -q 'skill://globalize-mcp-project-setup/SKILL.md' "$GUIDE" && pass "guide can read the project skill from the server" || fail "guide has no skill:// fallback for globalize-mcp-project-setup"
for tool in list_github_installations start_github_install list_repository_branches preview_workflow_setup set_up_workflow start_workflow_run; do
  grep -q "\`$tool\`" "$PROJECT" && pass "project setup uses $tool" || fail "project setup never names $tool"
done
grep -qE '\b(npx|npm|globalize) ' "$PROJECT" && fail "project setup runs a shell command other than git" || pass "project setup runs no npx/npm/globalize command"

echo ""
echo "--- Report ---"
echo "  Passed: $PASS"
echo "  Failed: $FAIL"
[ "$FAIL" -eq 0 ]
