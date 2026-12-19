#!/usr/bin/env node
// Banned-words lint (monorepo CLAUDE.md §7 and §13), client copy.
//
// VITA does not diagnose, treat, cure, prescribe or detect disease. This scans every string
// literal and template text in src/ (user-facing strings and any prompt text in src/) for
// those words and fails when one is not allow-listed in lint/banned-words-allowlist.json.
//
// JSX text nodes count as client strings.
// Matching: case-insensitive, and the banned word must start at a word boundary, so
// "treatment" matches "treat" but "secure" does not match "cure". Identifiers and comments
// are not scanned. Spec files (*.spec.ts) are skipped.
//
// Exit code 0 when clean, 1 when a banned word is found outside the allow-list.

const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const SCAN_DIR = path.join(ROOT, 'src');
const ALLOWLIST_PATH = path.join(ROOT, 'lint', 'banned-words-allowlist.json');

const BANNED = [
  { word: 'diagnose', pattern: /\bdiagnos/i },
  { word: 'treat', pattern: /\btreat/i },
  { word: 'cure', pattern: /\bcure/i },
  { word: 'prescribe', pattern: /\bprescrib/i },
  { word: 'detect disease', pattern: /\bdetect\s+disease/i },
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.(spec|test)\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

function loadAllowlist() {
  if (!fs.existsSync(ALLOWLIST_PATH)) return [];
  const parsed = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
  if (!Array.isArray(parsed.entries)) throw new Error('banned-words-allowlist.json needs an "entries" array');
  for (const entry of parsed.entries) {
    if (!entry.file || !entry.contains || !entry.reason) {
      throw new Error(`Allow-list entry needs file, contains and reason: ${JSON.stringify(entry)}`);
    }
  }
  return parsed.entries;
}

// Collects every string-like literal with its line number.
function collectStrings(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      found.push({ text: node.text, line: line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function main() {
  const allowlist = loadAllowlist();
  const relative = (file) => path.relative(ROOT, file).split(path.sep).join('/');
  const violations = [];
  const usedAllowEntries = new Set();

  for (const file of walk(SCAN_DIR)) {
    const rel = relative(file);
    for (const { text, line } of collectStrings(file)) {
      for (const banned of BANNED) {
        if (!banned.pattern.test(text)) continue;
        const allowed = allowlist.find((entry) => entry.file === rel && text.includes(entry.contains));
        if (allowed) {
          usedAllowEntries.add(allowed);
          continue;
        }
        violations.push({ file: rel, line, word: banned.word, text: text.trim().slice(0, 160) });
      }
    }
  }

  const unusedEntries = allowlist.filter((entry) => !usedAllowEntries.has(entry));

  for (const entry of unusedEntries) {
    console.warn(`Unused allow-list entry (remove it or fix the file): ${entry.file} "${entry.contains}"`);
  }

  if (violations.length === 0) {
    console.log(`Banned-words lint: clean (${allowlist.length} allow-list entries).`);
    process.exit(0);
  }

  console.error(`Banned-words lint: ${violations.length} violation(s).`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  [${v.word}]  "${v.text}"`);
  }
  console.error('Fix the string, or add an allow-list entry in lint/banned-words-allowlist.json after review.');
  process.exit(1);
}

main();
