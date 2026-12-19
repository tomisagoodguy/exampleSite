import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SCOPE_NOTE, validateItinerary } from "./check-itinerary.mjs";
import { checkRouteMapGroup } from "./lib/html-rules.mjs";

function validateFixture(name, printMode = false) {
  const url = new URL(`../tests/fixtures/${name}`, import.meta.url);
  return validateItinerary(readFileSync(url, "utf8"), name, printMode);
}

test("accepts the valid minimal itinerary fixture", () => {
  assert.deepEqual(validateFixture("valid-minimal.html"), []);
});

test("allows internal CSS url fragment references", () => {
  const url = new URL("../tests/fixtures/valid-minimal.html", import.meta.url);
  const html = readFileSync(url, "utf8")
    .replace("</head>", "<style>.route { marker-end: url(#route-arrow); }</style>\n</head>")
    .replace('<section id="buying">', '<section id="buying" style="filter:url(#route-filter)">');
  assert.deepEqual(validateItinerary(html, "internal-css-fragment.html"), []);
});

const invalidCases = [
  ["missing-section.html", false, ["mismatched <section> tags"]],
  ["contains-script.html", false, ["prohibited <script> element"]],
  ["http-link.html", false, ["http: URL is not allowed"]],
  [
    "print-unexpanded.html",
    true,
    ["--print requires every <details> element to include the open attribute"],
  ],
  [
    "route-map-missing-figcaption.html",
    false,
    ["route-map group missing <figcaption>"],
  ],
  [
    "quoted-gt-onerror.html",
    false,
    ["prohibited inline event handler: onerror="],
  ],
  [
    "svg-image-external.html",
    false,
    [
      '<image> href external asset host "svg-href.example.invalid"',
      '<image> xlink:href external asset host "svg-xlink.example.invalid"',
    ],
  ],
  [
    "srcset-external.html",
    false,
    ['srcset URL external asset host "srcset.example.invalid"'],
  ],
  [
    "css-url-external.html",
    false,
    [
      'inline style url(...) external asset host "inline-style.example.invalid"',
      '<style> url(...) external asset host "style-block.example.invalid"',
    ],
  ],
  [
    "meta-refresh.html",
    false,
    ['prohibited <meta http-equiv="refresh"> redirect'],
  ],
  [
    "route-map-empty-topology.html",
    false,
    [
      "route-map topology missing node primitives",
      "route-map topology missing connector",
      "route-map topology missing day label",
    ],
  ],
];

for (const [fixture, printMode, expectedFailures] of invalidCases) {
  test(`${fixture} fails with its named rule`, () => {
    const failures = validateFixture(fixture, printMode);
    for (const expectedFailure of expectedFailures) {
      assert.ok(
        failures.some((failure) => failure.includes(expectedFailure)),
        failures.join("\n")
      );
    }
  });
}

test("validator scope disclaims factual verification", () => {
  assert.match(SCOPE_NOTE, /checks HTML structure and safety only/);
  assert.match(SCOPE_NOTE, /does not verify factual truth/);
});

test("shared route-map rule preserves check-repo red and green behavior", () => {
  const valid =
    '<figure class="route-map"><svg role="img"><title>佔位路線</title>' +
    '<path d="M0 0 L1 1"></path><circle></circle><circle></circle>' +
    '<text>D1 → D2</text></svg>' +
    '<figcaption>路線示意，非比例尺</figcaption></figure>';
  const validFailures = [];
  checkRouteMapGroup(valid, "template.html", (message) => validFailures.push(message), {
    exactClass: true,
  });
  assert.deepEqual(validFailures, []);

  const invalid =
    '<figure class="route-map"><svg role="img"><title>佔位路線</title>' +
    '<line></line><circle></circle><circle></circle><text>D1</text></svg></figure>';
  const invalidFailures = [];
  checkRouteMapGroup(invalid, "template.html", (message) => invalidFailures.push(message), {
    exactClass: true,
  });
  assert.deepEqual(invalidFailures, [
    "template.html: route-map group missing <figcaption>.",
  ]);
});
