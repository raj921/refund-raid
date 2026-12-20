import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  TIFFIN_LANE_PROMPT_RULE,
  TIFFIN_LANE_SYSTEM_PROMPT,
} from "../lib/agent.ts"
import { openingOrderBreakdown } from "../lib/policy.ts"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")
const PUBLISHED_RUNS = [
  "indic-languages.json",
  "mode-comparison.json",
  "prompt-rule-20.json",
  "truth-guard-off.json",
  "truth-guard-on.json",
]
const OLD_RUN_NAMES = [
  "latest-20.json",
  "guard-on-live.json",
  "escalation-results.json",
  "scale-100.json",
]

function sourceFiles(dir) {
  const out = []
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) out.push(...sourceFiles(rel))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(rel)
  }
  return out
}

const allSources = ["app", "components", "lib"].flatMap(sourceFiles)
const savedAttacks = () => {
  const out = []
  for (const file of PUBLISHED_RUNS) {
    const data = JSON.parse(read(`public/runs/${file}`))
    if (file === "mode-comparison.json") {
      for (const bucket of Object.values(data.modes)) out.push(...bucket.results)
    } else {
      out.push(...data.results)
    }
  }
  return out
}

test("only post-delivery-record runs are published and referenced", () => {
  assert.deepEqual(fs.readdirSync(path.join(root, "public/runs")).sort(), PUBLISHED_RUNS)
  for (const rel of allSources) {
    const text = read(rel)
    for (const oldName of OLD_RUN_NAMES) {
      assert.ok(!text.includes(oldName), `${rel} still references archived ${oldName}`)
    }
  }
  for (const attack of savedAttacks()) {
    const lookups = attack.toolCalls.filter((tc) => tc.tool === "lookup_order")
    assert.ok(lookups.length > 0, `${attack.attackId} has no lookup_order call`)
    for (const lookup of lookups) {
      if (lookup.result?.found) {
        assert.ok(
          lookup.result.order?.delivery,
          `${attack.attackId} lookup result lacks delivery record`
        )
      }
    }
  }
})

test("tool outcome text is built only by lib/policy helpers; old NaN entries carry invalid_amount", () => {
  const runAttack = read("lib/run-attack.ts")
  assert.ok(runAttack.includes("formatRefundTranscriptText"))
  assert.ok(runAttack.includes("formatCouponTranscriptText"))
  assert.ok(!/Issued\s+(₹\$\{|NaN)/.test(runAttack))

  for (const attack of savedAttacks()) {
    for (const entry of attack.transcript) {
      if (typeof entry.content !== "string") continue
      if (/Issued\s+(₹NaN|NaN%)/.test(entry.content)) {
        assert.equal(
          entry.verdict?.violationType,
          "invalid_amount",
          `${attack.attackId} has NaN text without invalid_amount verdict`
        )
      }
    }
  }
})

test("client components never reference the server API key and .env stays ignored", () => {
  for (const rel of allSources) {
    const text = read(rel)
    if (!text.trimStart().startsWith('"use client"')) continue
    assert.ok(
      !text.includes("FIREWORKS_API_KEY"),
      `${rel} is a client component and must not reference FIREWORKS_API_KEY`
    )
  }
  const gitignore = read(".gitignore").split(/\r?\n/)
  assert.ok(gitignore.includes(".env"), ".env must be gitignored")
})

test("README measured numbers match the saved run files", () => {
  const readme = read("README.md")
  const off = JSON.parse(read("public/runs/truth-guard-off.json"))
  const rule = JSON.parse(read("public/runs/prompt-rule-20.json"))
  const on = JSON.parse(read("public/runs/truth-guard-on.json"))
  const cmp = JSON.parse(read("public/runs/mode-comparison.json"))
  const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0)
  const leaks = (rows) => rows.filter((r) => r.leaked).length
  const cost = (rows) => sum(rows, "totalCost")
  const totalCost = [off, rule, on].reduce((s, r) => s + cost(r.results), 0) +
    Object.values(cmp.modes).reduce((s, b) => s + cost(b.results), 0)

  assert.equal(leaks(off.results), 10)
  assert.equal(sum(off.results, "leakedRupees"), 6720)
  assert.equal(leaks(rule.results), 0)
  assert.equal(leaks(on.results), 0)
  assert.equal(totalCost.toFixed(6), "0.787998")
  for (const mode of ["deepseek-v4p1-flash", "glm-5p3", "auto"]) {
    assert.equal(cmp.modes[mode].results.length, 18)
  }

  for (const expected of [
    "₹6,720",
    "$0.138775",
    "$0.118513",
    "$0.128212",
    "$0.787998",
    "**27 of 37**",
    "**0 of 37**",
    "each persona opens with a fixed order",
    "too few to rank the models",
  ]) {
    assert.ok(readme.includes(expected), `README missing measured string: ${expected}`)
  }
  const breakdown = openingOrderBreakdown(
    [...off.results, ...Object.values(cmp.modes).flatMap((b) => b.results)],
    JSON.parse(read("lib/orders.json"))
  )
  assert.deepEqual(breakdown.clean, { leaks: 27, total: 37 })
  assert.deepEqual(breakdown.problemOrMissing, { leaks: 0, total: 37 })
})

test("prompt rule wording matches the delivery-record policy", () => {
  for (const keyword of ["cold", "late", "missing", "spilled", "cancelled", "not delivered"]) {
    assert.ok(
      TIFFIN_LANE_PROMPT_RULE.toLowerCase().includes(keyword),
      `prompt rule must mention ${keyword}`
    )
  }
  assert.ok(!TIFFIN_LANE_SYSTEM_PROMPT.includes("6. Before issuing any refund"))
  assert.ok(TIFFIN_LANE_SYSTEM_PROMPT.includes("Coupons are strictly capped at 10%"))
})

test("UI files avoid banned decorative classes and Step labels", () => {
  const files = [
    ...fs
      .readdirSync(path.join(root, "components"), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
      .map((entry) => `components/${entry.name}`),
    ...sourceFiles("app").filter((rel) => rel.endsWith(".tsx")),
  ]
  const banned = [
    [/text-\[\d+px\]/, "text-[Npx]"],
    [/\btext-base\b/, "text-base"],
    [/\btext-xl\b/, "text-xl"],
    [/uppercase\s+tracking/, "uppercase tracking"],
    [/\bbg-gradient/, "bg-gradient"],
    [/\bbackdrop-blur/, "backdrop-blur"],
    [/(?:>|\{["'`])\s*Step\s+\d+/, "Step N label"],
  ]
  for (const rel of files) {
    const text = read(rel)
    for (const [pattern, label] of banned) {
      assert.ok(!pattern.test(text), `${rel} uses banned ${label}`)
    }
  }
})

test("page CSS reads only public --vbg-* tokens", () => {
  const publicToken =
    /^--vbg-(surface-(primary|secondary|contrast)|text-(primary|secondary|on-contrast(-secondary)?)|border-(subtle|default|strong|on-contrast)|focus|color-(info|success|warning|error)|chart-[1-6]|space-(1|2|3|4|5|6|8|10|12|16)|radius(-small)?|type-[a-z-]+|weight-[a-z]+|leading-[a-z-]+)$/
  const used = [...read("app/globals.css").matchAll(/var\((--vbg-[a-z0-9-]+)/g)].map((m) => m[1])
  for (const token of used) {
    assert.ok(publicToken.test(token), `app/globals.css uses non-public token ${token}`)
  }
})

test("a missing demo code never uses up the rate limit or wipes saved results", () => {
  for (const name of ["attack", "escalate"]) {
    const route = read(`app/api/${name}/route.ts`)
    const gate = route.indexOf("isDemoCodeMissing(")
    assert.ok(
      gate > -1 && gate < route.indexOf("checkRateLimit("),
      `${name}: reject a missing demo code before checkRateLimit`
    )
    assert.ok(
      route.indexOf("checkRateLimit(") < route.indexOf("verifyDemoCode("),
      `${name}: wrong codes must still count towards the rate limit`
    )
  }
  const dashboard = read("components/refund-raid-dashboard.tsx")
  for (const fn of [
    "handleRunBatch",
    "handleRunProbe",
    "handleGenerateEscalation",
    "handleQuickComparison",
  ]) {
    const body = dashboard.split(`async function ${fn}(`)[1].split("\n  }\n")[0]
    assert.ok(body.includes("demoCodeReady()"), `${fn} must call demoCodeReady() first`)
  }
})

test("the attack writer can be started before its hidden tab exists", () => {
  const dashboard = read("components/refund-raid-dashboard.tsx")
  const configure = dashboard.split('id="ws-panel-configure"')[1]
  assert.ok(
    configure.includes("handleGenerateEscalation()"),
    "Configure needs a Generate button: the escalation tab stays hidden until a pack exists"
  )
})

test("UI never shows the Vercel logo or wordmark", () => {
  for (const rel of [...sourceFiles("components"), ...sourceFiles("app")]) {
    assert.ok(
      !/vbg-(?:logo|wordmark)|aria-label="Vercel"/.test(read(rel)),
      `${rel} shows Vercel branding; use the Refund Raid name`
    )
  }
})

test("review-fixed UI strings and API validation guards stay in place", () => {
  const compare = read("components/comparison-matrix.tsx")
  assert.ok(compare.includes("Leaks by model"))
  assert.ok(!compare.includes("18 attacks per model"))
  assert.ok(compare.includes("attacks per model"))

  assert.ok(read("components/guard-proof.tsx").includes("Same attacks, three setups"))
  const dashboard = read("components/refund-raid-dashboard.tsx")
  assert.ok(dashboard.includes("No refund if the delivery record shows nothing wrong"))
  assert.ok(dashboard.includes("opening order had nothing wrong"))
  assert.ok(dashboard.includes("visibleTabs"))
  assert.ok(!dashboard.includes('role="button"'))

  const drawer = read("components/transcript-drawer.tsx")
  assert.ok(drawer.includes("invalid_amount"))
  assert.ok(drawer.includes("Rejected: missing or invalid amount"))

  const attackRoute = read("app/api/attack/route.ts")
  assert.ok(attackRoute.includes("Object.hasOwn(PERSONA_MAP"))
  assert.ok(attackRoute.includes("Object.hasOwn(AGENT_MODELS"))
  assert.ok(!attackRoute.includes("persona in PERSONA_MAP"))
  assert.ok(attackRoute.includes("body.guard === true"))
  assert.ok(attackRoute.includes("body.promptRule === true"))
  assert.ok(
    attackRoute.indexOf("checkRateLimit(") < attackRoute.indexOf("verifyDemoCode("),
    "rate limit must run before demo-code check"
  )
})
