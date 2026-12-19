function findRouteMap(markup, exactClass) {
  if (exactClass) {
    return markup.match(
      /<figure\b[^>]*\bclass="route-map"[^>]*>([\s\S]*?)<\/figure>/i
    );
  }

  for (const figure of markup.matchAll(/<figure\b([^>]*)>([\s\S]*?)<\/figure>/gi)) {
    const classAttribute = figure[1].match(
      /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
    );
    const classValue = classAttribute?.[1] ?? classAttribute?.[2] ?? classAttribute?.[3] ?? "";
    if (classValue.split(/\s+/).includes("route-map")) {
      return [figure[0], figure[2]];
    }
  }

  return null;
}

export function checkRouteMapGroup(markup, file, fail, options = {}) {
  const routeMap = findRouteMap(markup, options.exactClass === true);

  if (!routeMap) {
    fail(file + ': route-map group missing <figure class="route-map"> block.');
    return;
  }

  const block = routeMap[1];
  const svg = block.match(/(<svg\b[^>]*>)([\s\S]*?)<\/svg>/i);
  const svgTag = svg?.[1] ?? block.match(/<svg\b[^>]*>/i)?.[0];
  if (!svgTag) {
    fail(file + ": route-map group missing <svg>.");
  } else if (!/\brole="img"/i.test(svgTag)) {
    fail(file + ': route-map <svg> missing role="img".');
  }

  const topology = (svg?.[2] ?? "").replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, "");
  const nodeCount = [...topology.matchAll(/<circle\b/gi)].length;
  if (nodeCount < 2) {
    fail(
      file +
        `: route-map topology missing node primitives: requires at least 2 <circle> elements (found ${nodeCount}).`
    );
  }

  if (!/<(?:path|line)\b/i.test(topology)) {
    fail(
      file +
        ": route-map topology missing connector: requires at least 1 <path> or <line> element outside <defs>."
    );
  }

  const hasDayLabel = [...topology.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)].some(
    (match) => /D\d/.test(match[1].replace(/<[^>]+>/g, ""))
  );
  if (!hasDayLabel) {
    fail(
      file +
        ": route-map topology missing day label: requires at least 1 <text> containing /D\\d/."
    );
  }

  const title = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!title || title[1].replace(/<[^>]+>/g, "").trim() === "") {
    fail(file + ": route-map group missing a non-empty <title>.");
  }

  const caption = block.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i);
  if (!caption) {
    fail(file + ": route-map group missing <figcaption>.");
  } else if (!caption[1].includes("路線示意，非比例尺")) {
    fail(file + ': route-map <figcaption> missing "路線示意，非比例尺".');
  }
}
