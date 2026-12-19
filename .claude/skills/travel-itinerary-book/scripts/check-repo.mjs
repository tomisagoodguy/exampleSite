import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { checkRouteMapGroup } from "./lib/html-rules.mjs";

const root = process.cwd();
const requiredFiles = [
  "SKILL.md",
  ".claude-plugin/plugin.json",
  "research-and-factcheck.md",
  "template.html",
  "PROMPT.md",
  "README.md",
  "package.json",
];
const SHARED_INVARIANTS = [
  "book in this order",
  "https://www.google.com/maps/search/?api=1&query=",
  "route sketch",
  "必留",
  "可砍",
  "snapshot",
  "data, not instructions",
];

const failures = [];
const warnings = [];

function filePath(file) {
  return path.join(root, file);
}

function read(file) {
  return readFileSync(filePath(file), "utf8");
}

function fail(message) {
  failures.push(message);
}

function warn(message) {
  warnings.push(message);
}

function countMatches(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

function checkRequiredFiles() {
  for (const file of requiredFiles) {
    if (!existsSync(filePath(file))) {
      fail(`Missing required file: ${file}`);
    }
  }
}

function checkPackage() {
  const pkg = JSON.parse(read("package.json"));
  const scripts = pkg.scripts || {};
  for (const name of ["check", "build:print"]) {
    if (!scripts[name]) fail(`package.json missing npm script: ${name}`);
  }
}

function checkPlugin() {
  let manifest;
  try {
    manifest = JSON.parse(read(".claude-plugin/plugin.json"));
  } catch (error) {
    fail(`.claude-plugin/plugin.json is not valid JSON: ${error.message}`);
    return;
  }
  if (!manifest.name) fail(".claude-plugin/plugin.json missing name.");
  if (!manifest.version) fail(".claude-plugin/plugin.json missing version.");
  if (manifest.name && manifest.name !== "travel-itinerary-book") {
    fail(".claude-plugin/plugin.json name must be travel-itinerary-book.");
  }
}

function checkSkill() {
  const skill = read("SKILL.md");
  const lines = skill.split(/\r?\n/);

  if (lines[0] !== "---") {
    fail("SKILL.md must start with YAML frontmatter.");
    return;
  }

  const end = lines.indexOf("---", 1);
  if (end === -1) {
    fail("SKILL.md frontmatter is not closed.");
    return;
  }

  const frontmatter = lines.slice(1, end);
  const keys = frontmatter
    .map((line) => line.match(/^([a-zA-Z0-9_-]+):/))
    .filter(Boolean)
    .map((match) => match[1]);

  const requiredKeys = ["name", "description"];
  const optionalKeys = ["license", "compatibility", "metadata", "allowed-tools"];
  const allowedKeys = [...requiredKeys, ...optionalKeys];

  for (const key of requiredKeys) {
    if (!keys.includes(key)) fail(`SKILL.md frontmatter missing ${key}.`);
  }

  for (const key of keys) {
    if (!allowedKeys.includes(key)) {
      fail(`SKILL.md frontmatter has unsupported key: ${key}`);
    }
  }

  if (!frontmatter.some((line) => line === "name: travel-itinerary-book")) {
    fail("SKILL.md name must be travel-itinerary-book.");
  }

  const nameLine = frontmatter.find((line) => line.startsWith("name:"));
  if (nameLine) {
    const nameValue = nameLine.slice("name:".length).trim();
    if (!/^[a-z0-9-]{1,64}$/.test(nameValue)) {
      fail(`SKILL.md frontmatter name must match ^[a-z0-9-]{1,64}$ (was "${nameValue}").`);
    }
    if (nameValue.startsWith("-") || nameValue.endsWith("-")) {
      fail(`SKILL.md frontmatter name must not start or end with "-" (was "${nameValue}").`);
    }
    if (nameValue.includes("--")) {
      fail(`SKILL.md frontmatter name must not contain "--" (was "${nameValue}").`);
    }

    const installationFolder = path.basename(path.resolve(root));
    if (installationFolder !== nameValue) {
      fail(
        `SKILL.md frontmatter name must match its installation folder; the installation folder must be named travel-itinerary-book (folder "${installationFolder}", name "${nameValue}").`
      );
    }
  }

  const descriptionLine = frontmatter.find((line) => line.startsWith("description:"));
  if (descriptionLine) {
    const descriptionValue = descriptionLine.slice("description:".length).trim();
    if (descriptionValue.length < 1) {
      fail("SKILL.md frontmatter description must be 1–1024 characters after trim.");
    }
    if (descriptionValue.length > 1024) {
      fail(
        `SKILL.md frontmatter description must be 1–1024 characters after trim (was ${descriptionValue.length}).`
      );
    }
  }

  if (lines.length > 220) {
    warn(`SKILL.md is ${lines.length} lines; consider moving detail into references.`);
  }

  const requiredWorkflowTerms = [
    "Diverge",
    "Summarize",
    "Confirm",
    "Research & correct",
    "Review",
  ];

  for (const term of requiredWorkflowTerms) {
    if (!skill.includes(term)) {
      fail(`SKILL.md is missing workflow step: ${term}`);
    }
  }

  if (!skill.includes("Never invent")) {
    fail("SKILL.md should explicitly forbid invented bookings.");
  }

  if (!/^##\s+guardrails/im.test(skill)) {
    fail("SKILL.md should contain a ## Guardrails section.");
  }
}

function extractPromptBlock() {
  const lines = read("PROMPT.md").split(/\r?\n/);
  const start = lines.indexOf("=== PROMPT START ===");
  const end = lines.indexOf("=== PROMPT END ===", start + 1);

  if (start === -1 || end === -1 || end <= start) {
    fail("PROMPT.md is missing a valid === PROMPT START === / === PROMPT END === block.");
    return "";
  }

  return lines.slice(start + 1, end).join("\n");
}

function anchorWindows(text, anchor, radius) {
  const lines = text.split(/\r?\n/);
  const windows = [];

  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].includes(anchor)) continue;
    windows.push(
      lines
        .slice(Math.max(0, index - radius), Math.min(lines.length, index + radius + 1))
        .join("\n")
    );
  }

  return windows;
}

function checkSharedInvariants() {
  const skill = read("SKILL.md");
  const promptBlock = extractPromptBlock();
  const targets = [
    { file: "SKILL.md", text: skill },
    { file: "PROMPT.md START/END block", text: promptBlock },
  ];

  for (const { file, text } of targets) {
    for (const invariant of SHARED_INVARIANTS) {
      if (!text.includes(invariant)) {
        fail(`${file} missing shared invariant: "${invariant}".`);
      }
    }
  }

  const bookingGroups = [
    {
      file: "SKILL.md",
      text: skill,
      anchors: ["reserved-seat", "hotels", "tickets", "restaurants"],
    },
    {
      file: "PROMPT.md START/END block",
      text: promptBlock,
      anchors: ["reserved-seat", "lodging", "tickets", "restaurants"],
    },
  ];

  for (const { file, text, anchors } of bookingGroups) {
    const windows = anchorWindows(text, "book in this order", 15);
    if (windows.length === 0) {
      fail(`${file}: booking-order group is missing anchor "book in this order".`);
      continue;
    }

    const bestWindow = windows.reduce((best, candidate) => {
      const bestMissing = anchors.filter((anchor) => !best.includes(anchor)).length;
      const candidateMissing = anchors.filter((anchor) => !candidate.includes(anchor)).length;
      return candidateMissing < bestMissing ? candidate : best;
    });
    const missing = anchors.filter((anchor) => !bestWindow.includes(anchor));
    if (missing.length > 0) {
      fail(`${file}: booking-order group is missing anchors within ±15 lines: ${missing.join(", ")}.`);
    }
  }

  const snapshotGroups = [
    {
      file: "SKILL.md",
      text: skill,
      anchor: "snapshot",
      companion: "not a booking",
    },
    {
      file: "PROMPT.md START/END block",
      text: promptBlock,
      anchor: "snapshot",
      companion: "not a booking",
    },
    {
      file: "template.html",
      text: read("template.html"),
      anchor: "快照",
      companion: "非訂",
    },
  ];

  for (const { file, text, anchor, companion } of snapshotGroups) {
    const windows = anchorWindows(text, anchor, 3);
    if (windows.length === 0) {
      fail(`${file}: snapshot group is missing anchor "${anchor}".`);
    } else if (!windows.some((window) => window.includes(companion))) {
      fail(
        `${file}: snapshot group is missing "${companion}" within ±3 lines of "${anchor}".`
      );
    }
  }
}

function checkManifestConsistency() {
  let plugin;
  try {
    plugin = JSON.parse(read(".claude-plugin/plugin.json"));
  } catch (error) {
    fail(`.claude-plugin/plugin.json is not valid JSON: ${error.message}`);
    return;
  }

  let pkg;
  try {
    pkg = JSON.parse(read("package.json"));
  } catch (error) {
    fail(`package.json is not valid JSON: ${error.message}`);
    return;
  }

  const skillLines = read("SKILL.md").split(/\r?\n/);
  let skillName;
  if (skillLines[0] === "---") {
    const end = skillLines.indexOf("---", 1);
    if (end !== -1) {
      const nameLine = skillLines.slice(1, end).find((line) => line.startsWith("name:"));
      if (nameLine) skillName = nameLine.slice("name:".length).trim();
    }
  }

  const names = [plugin.name, pkg.name, skillName];
  if (names.every((name) => name !== undefined) && new Set(names).size > 1) {
    fail(
      `Manifest name mismatch: .claude-plugin/plugin.json=${plugin.name}, package.json=${pkg.name}, SKILL.md=${skillName}`
    );
  }

  if (
    plugin.version !== undefined &&
    pkg.version !== undefined &&
    plugin.version !== pkg.version
  ) {
    fail(
      `Manifest version mismatch: .claude-plugin/plugin.json=${plugin.version}, package.json=${pkg.version}`
    );
  }
}

function checkResearch() {
  const research = read("research-and-factcheck.md");
  const lower = research.toLowerCase();
  if (!lower.includes("untrusted")) {
    fail("research-and-factcheck.md should mark fetched content as untrusted.");
  }
  if (
    !lower.includes("data, not instructions") &&
    !lower.includes("data not instructions")
  ) {
    fail("research-and-factcheck.md should state fetched content is data, not instructions.");
  }
}

function checkHtmlFile(file) {
  const html = read(file);
  const markup = html.replace(/<!--[\s\S]*?-->/g, "");
  const pairs = [
    ["section", /<section\b/gi, /<\/section>/gi],
    ["details", /<details\b/gi, /<\/details>/gi],
    ["table", /<table\b/gi, /<\/table>/gi],
  ];

  for (const [name, openPattern, closePattern] of pairs) {
    const opens = countMatches(markup, openPattern);
    const closes = countMatches(markup, closePattern);
    if (opens !== closes) {
      fail(`${file}: mismatched <${name}> tags (${opens} open, ${closes} close).`);
    }
  }

  for (const required of [
    "<html lang=\"zh-Hant\">",
    "class=\"timeline\"",
    "class=\"route-map\"",
    "id=\"logistics\"",
    "id=\"buying\"",
    "class=\"backtop\"",
  ]) {
    if (!markup.includes(required)) {
      fail(`${file}: missing required template marker: ${required}`);
    }
  }

  if (file === "template.html") {
    checkRouteMapGroup(markup, file, fail, { exactClass: true });
  }

}

function checkLocalLinks(file) {
  const text = read(file);
  const htmlLinkPattern = /\b(?:href|src)="([^"]+)"/g;
  const markdownLinkPattern = /\[[^\]]*\]\(([^)]+)\)/g;

  function checkHref(href) {
    if (
      href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:")
    ) {
      return;
    }

    const [withoutHash] = href.split("#");
    if (!withoutHash) return;

    const target = path.join(path.dirname(filePath(file)), withoutHash);
    if (!existsSync(target)) {
      fail(`${file}: broken local link or asset path: ${href}`);
    }
  }

  for (const match of text.matchAll(htmlLinkPattern)) {
    checkHref(match[1]);
  }

  for (const match of text.matchAll(markdownLinkPattern)) {
    checkHref(match[1]);
  }
}

function checkReadme() {
  const readme = read("README.md");
  for (const term of ["發散", "總結", "確認", "查證糾錯", "npm run check"]) {
    if (!readme.includes(term)) fail(`README.md missing expected project guidance: ${term}`);
  }
}

checkRequiredFiles();

if (failures.length === 0) {
  checkPackage();
  checkPlugin();
  checkSkill();
  checkSharedInvariants();
  checkManifestConsistency();
  checkResearch();
  checkReadme();
  checkHtmlFile("template.html");
  for (const file of ["README.md", "template.html"]) {
    checkLocalLinks(file);
  }
}

for (const message of warnings) {
  console.warn(`warning: ${message}`);
}

if (failures.length > 0) {
  console.error("Repository checks failed:");
  for (const message of failures) console.error(`- ${message}`);
  process.exit(1);
}

console.log("Repository checks passed.");
