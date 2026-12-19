import { readFileSync } from "node:fs";
import path from "node:path";
import { checkRouteMapGroup } from "./lib/html-rules.mjs";

export const SCOPE_NOTE =
  "This validator checks HTML structure and safety only; it does not verify factual truth.";
const ALLOWED_ASSET_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

function parseAttributes(tag) {
  const attributes = [];
  const pattern = /\b([^\s"'<>\/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g;
  for (const match of tag.matchAll(pattern)) {
    attributes.push({
      name: match[1].toLowerCase(),
      value: match[2] ?? match[3] ?? match[4] ?? "",
    });
  }
  return attributes;
}

function parseOpeningTags(markup) {
  const tags = [];

  for (let start = 0; start < markup.length; start += 1) {
    if (markup[start] !== "<" || !/[a-z]/i.test(markup[start + 1] ?? "")) {
      continue;
    }

    let quote = null;
    let end = start + 1;
    for (; end < markup.length; end += 1) {
      const character = markup[end];
      if (quote !== null) {
        if (character === quote) quote = null;
      } else if (character === '"' || character === "'") {
        quote = character;
      } else if (character === ">") {
        break;
      }
    }

    if (end >= markup.length) continue;

    const raw = markup.slice(start, end + 1);
    const name = raw.match(/^<\s*([a-z][\w:-]*)/i)?.[1]?.toLowerCase() ?? "";
    tags.push({
      raw,
      name,
      attributes: parseAttributes(raw),
      start,
      end: end + 1,
    });
    start = end;
  }

  return tags;
}

function attributeValue(tag, name) {
  return tag.attributes.find((attribute) => attribute.name === name)?.value;
}

function hasAttribute(tag, name) {
  const pattern = new RegExp(
    `\\s${name}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+))?(?=\\s|/?>)`,
    "i"
  );
  return pattern.test(tag.raw);
}

function hasClass(tag, className) {
  const classes = attributeValue(tag, "class")?.trim().split(/\s+/) ?? [];
  return classes.includes(className);
}

function countMatches(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

function srcsetUrls(value) {
  return value
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0] ?? "")
    .filter(Boolean);
}

function cssUrls(css) {
  const urls = [];
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const pattern = /\burl\s*\(/gi;
  let match;

  while ((match = pattern.exec(withoutComments)) !== null) {
    let index = pattern.lastIndex;
    while (/\s/.test(withoutComments[index] ?? "")) index += 1;

    const quote =
      withoutComments[index] === '"' || withoutComments[index] === "'"
        ? withoutComments[index]
        : null;
    if (quote !== null) index += 1;

    const valueStart = index;
    let escaped = false;
    while (index < withoutComments.length) {
      const character = withoutComments[index];
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (quote !== null ? character === quote : character === ")") {
        break;
      }
      index += 1;
    }

    const value = withoutComments.slice(valueStart, index).trim();
    if (quote !== null && withoutComments[index] === quote) index += 1;
    while (/\s/.test(withoutComments[index] ?? "")) index += 1;

    const malformed = withoutComments[index] !== ")";
    urls.push({ value, malformed });
    if (!malformed) pattern.lastIndex = index + 1;
  }

  return urls;
}

function validateLinkUrl(value, attributeName, file, fail) {
  if (/^(?:https:|#|mailto:)/i.test(value)) return;

  if (/^http:/i.test(value)) {
    fail(`${file}: http: URL is not allowed in ${attributeName}: ${value}`);
  } else {
    fail(
      `${file}: ${attributeName} must use https:, #, or mailto: (was "${value}").`
    );
  }
}

function validateAssetUrl(value, context, file, fail, allowFragment = false) {
  if (allowFragment && /^#[^\s]*$/.test(value)) return;

  if (!/^https:/i.test(value)) {
    if (/^http:/i.test(value)) {
      fail(`${file}: http: URL is not allowed in ${context}: ${value}`);
    } else {
      fail(`${file}: ${context} asset URL must use https: (was "${value}").`);
    }
    return;
  }

  let hostname;
  try {
    hostname = new URL(value).hostname.toLowerCase();
  } catch {
    fail(`${file}: invalid https: asset URL in ${context}: ${value}`);
    return;
  }

  if (!ALLOWED_ASSET_HOSTS.has(hostname)) {
    fail(
      `${file}: ${context} external asset host "${hostname}" is not allowed; only fonts.googleapis.com and fonts.gstatic.com are permitted.`
    );
  }
}

function validateCssUrls(css, context, file, fail) {
  for (const { value, malformed } of cssUrls(css)) {
    if (malformed || value === "") {
      fail(`${file}: malformed ${context} url(...).`);
      continue;
    }
    validateAssetUrl(value, `${context} url(...)`, file, fail, true);
  }
}

export function validateItinerary(html, file, printMode = false) {
  const failures = [];
  const fail = (message) => failures.push(message);
  const markup = html.replace(/<!--[\s\S]*?-->/g, "");
  const tags = parseOpeningTags(markup);

  if (!/<!doctype\s+html\s*>/i.test(markup)) {
    fail(`${file}: missing <!DOCTYPE html>.`);
  }

  const htmlTag = tags.find((tag) => tag.name === "html");
  if (!htmlTag || attributeValue(htmlTag, "lang")?.toLowerCase() !== "zh-hant") {
    fail(`${file}: missing <html lang="zh-Hant">.`);
  }

  const hasViewport = tags.some(
    (tag) =>
      tag.name === "meta" &&
      attributeValue(tag, "name")?.toLowerCase() === "viewport"
  );
  if (!hasViewport) fail(`${file}: missing <meta name="viewport">.`);

  const title = markup.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!title || title[1].replace(/<[^>]+>/g, "").trim() === "") {
    fail(`${file}: missing a non-empty <title>.`);
  }

  const requiredMarkers = [
    [tags.some((tag) => hasClass(tag, "timeline")), 'class="timeline"'],
    [tags.some((tag) => attributeValue(tag, "id") === "logistics"), 'id="logistics"'],
    [tags.some((tag) => attributeValue(tag, "id") === "buying"), 'id="buying"'],
    [tags.some((tag) => hasClass(tag, "backtop")), 'class="backtop"'],
  ];
  for (const [present, marker] of requiredMarkers) {
    if (!present) fail(`${file}: missing required itinerary marker: ${marker}.`);
  }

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

  const idCounts = new Map();
  for (const tag of tags) {
    const id = attributeValue(tag, "id");
    if (id !== undefined) idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
  }
  for (const [id, count] of idCounts) {
    if (count > 1) fail(`${file}: duplicate id="${id}" (${count} occurrences).`);
  }

  for (const tagName of ["script", "iframe", "object", "embed"]) {
    if (new RegExp(`<${tagName}\\b`, "i").test(markup)) {
      fail(`${file}: prohibited <${tagName}> element.`);
    }
  }

  if (/javascript:/i.test(markup)) {
    fail(`${file}: prohibited javascript: URL.`);
  }

  for (const tag of tags) {
    if (
      tag.name === "meta" &&
      attributeValue(tag, "http-equiv")?.trim().toLowerCase() === "refresh"
    ) {
      fail(`${file}: prohibited <meta http-equiv="refresh"> redirect.`);
    }

    for (const attribute of tag.attributes) {
      if (/^on\w+$/i.test(attribute.name)) {
        fail(`${file}: prohibited inline event handler: ${attribute.name}=.`);
      }

      const value = attribute.value.trim();

      if (attribute.name === "style") {
        validateCssUrls(value, "inline style", file, fail);
        continue;
      }

      if (attribute.name === "srcset") {
        for (const url of srcsetUrls(value)) {
          validateAssetUrl(url, "srcset URL", file, fail);
        }
        continue;
      }

      if (attribute.name === "src") {
        validateAssetUrl(value, "src", file, fail);
        continue;
      }

      if (attribute.name !== "href" && attribute.name !== "xlink:href") continue;

      const isSvgAsset = tag.name === "image" || tag.name === "use";
      if (tag.name === "link" || isSvgAsset) {
        const context = isSvgAsset
          ? `<${tag.name}> ${attribute.name}`
          : `<link> ${attribute.name}`;
        validateAssetUrl(value, context, file, fail, isSvgAsset);
      } else {
        validateLinkUrl(value, attribute.name, file, fail);
      }
    }
  }

  for (const styleTag of tags.filter((tag) => tag.name === "style")) {
    const close = markup.toLowerCase().indexOf("</style", styleTag.end);
    const css = markup.slice(styleTag.end, close === -1 ? markup.length : close);
    validateCssUrls(css, "<style>", file, fail);
  }

  if (tags.some((tag) => hasClass(tag, "route-map"))) {
    checkRouteMapGroup(markup, file, fail);
  }

  if (printMode) {
    if (!html.includes("<!-- print-copy generated -->")) {
      fail(`${file}: --print requires <!-- print-copy generated -->.`);
    }

    const closedDetails = tags.filter(
      (tag) => tag.name === "details" && !hasAttribute(tag, "open")
    );
    if (closedDetails.length > 0) {
      fail(
        `${file}: --print requires every <details> element to include the open attribute (${closedDetails.length} missing).`
      );
    }
  }

  return failures;
}

function runCli(args) {
  const printMode = args.includes("--print");
  const unknownOptions = args.filter(
    (argument) => argument.startsWith("--") && argument !== "--print"
  );
  const files = args.filter(
    (argument) => argument !== "--print" && !argument.startsWith("--")
  );

  if (files.length !== 1 || unknownOptions.length > 0) {
    console.error("Usage: node scripts/check-itinerary.mjs <file.html> [--print]");
    console.error(SCOPE_NOTE);
    return 1;
  }

  const inputPath = path.resolve(files[0]);
  const displayFile = path.relative(process.cwd(), inputPath) || path.basename(inputPath);
  let html;
  try {
    html = readFileSync(inputPath, "utf8");
  } catch (error) {
    console.error(`Unable to read itinerary artifact ${displayFile}: ${error.message}`);
    console.error(SCOPE_NOTE);
    return 1;
  }

  const failures = validateItinerary(html, displayFile, printMode);
  if (failures.length > 0) {
    console.error("Itinerary artifact checks failed:");
    for (const message of failures) console.error(`- ${message}`);
    console.error(SCOPE_NOTE);
    return 1;
  }

  console.log(`Itinerary artifact checks passed: ${displayFile}`);
  console.log(SCOPE_NOTE);
  return 0;
}

if (path.basename(process.argv[1] ?? "") === "check-itinerary.mjs") {
  process.exitCode = runCli(process.argv.slice(2));
}
