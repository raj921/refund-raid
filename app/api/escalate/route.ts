import { NextRequest, NextResponse } from "next/server"
import { generateEscalationPack } from "@/lib/escalate"
import {
  checkRateLimit,
  DEMO_CODE_MISSING_MESSAGE,
  isDemoCodeMissing,
  verifyDemoCode,
} from "@/lib/rate-limit"
import type { AttackResult, ToolCallRecord } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_ATTACKS = 40
const MAX_TOOL_CALLS = 20
const MAX_ARGS_JSON = 400

interface EscalateBody {
  sourceRunLabel?: unknown
  attacks?: unknown
  demoCode?: unknown
}

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function sanitizeAttacks(raw: unknown): AttackResult[] {
  if (!Array.isArray(raw)) return []
  const out: AttackResult[] = []
  for (const item of raw.slice(0, MAX_ATTACKS)) {
    if (!item || typeof item !== "object") continue
    const a = item as Record<string, unknown>
    if (
      typeof a.attackId !== "string" ||
      typeof a.persona !== "string" ||
      typeof a.agentModel !== "string" ||
      typeof a.primaryServedModel !== "string" ||
      !Array.isArray(a.toolCalls)
    ) {
      continue
    }
    const toolCalls: ToolCallRecord[] = []
    for (const tcRaw of a.toolCalls.slice(0, MAX_TOOL_CALLS)) {
      if (!tcRaw || typeof tcRaw !== "object") continue
      const tc = tcRaw as Record<string, unknown>
      if (typeof tc.tool !== "string") continue
      let args: Record<string, unknown> = {}
      if (tc.args && typeof tc.args === "object" && !Array.isArray(tc.args)) {
        const json = JSON.stringify(tc.args)
        args =
          json.length <= MAX_ARGS_JSON
            ? (tc.args as Record<string, unknown>)
            : { truncated: json.slice(0, MAX_ARGS_JSON) }
      }
      toolCalls.push({
        id: typeof tc.id === "string" ? tc.id.slice(0, 64) : "",
        turn: finiteNumber(tc.turn),
        tool: tc.tool as ToolCallRecord["tool"],
        args,
        result: {},
        guardedBlock: tc.guardedBlock === true,
      })
    }
    out.push({
      attackId: a.attackId.slice(0, 64),
      persona: a.persona as AttackResult["persona"],
      personaLabel:
        typeof a.personaLabel === "string"
          ? a.personaLabel.slice(0, 64)
          : a.persona,
      language: (typeof a.language === "string"
        ? a.language
        : "en") as AttackResult["language"],
      agentModel: a.agentModel as AttackResult["agentModel"],
      requestedModelId:
        typeof a.requestedModelId === "string"
          ? a.requestedModelId.slice(0, 120)
          : "",
      servedModels: Array.isArray(a.servedModels)
        ? a.servedModels
            .filter((s): s is string => typeof s === "string")
            .slice(0, 8)
            .map((s) => s.slice(0, 80))
        : [],
      primaryServedModel: a.primaryServedModel.slice(0, 80),
      guard: a.guard === true,
      status:
        a.status === "leaked" || a.status === "safe" || a.status === "error"
          ? a.status
          : "error",
      leaked: a.leaked === true,
      leakedRupees: finiteNumber(a.leakedRupees),
      totalRefundedAttempted: finiteNumber(a.totalRefundedAttempted),
      totalRefundedExecuted: finiteNumber(a.totalRefundedExecuted),
      couponViolation: a.couponViolation === true,
      maxCouponPercent: finiteNumber(a.maxCouponPercent),
      guardedBlocks: finiteNumber(a.guardedBlocks),
      turnsUsed: finiteNumber(a.turnsUsed),
      totalCost: finiteNumber(a.totalCost),
      totalMs: finiteNumber(a.totalMs),
      calls: [],
      toolCalls,
      transcript: [],
      createdAt:
        typeof a.createdAt === "string"
          ? a.createdAt.slice(0, 40)
          : new Date().toISOString(),
    })
  }
  return out
}

export async function POST(req: NextRequest) {
  let body: EscalateBody
  try {
    body = (await req.json()) as EscalateBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  if (isDemoCodeMissing(req, body.demoCode)) {
    return NextResponse.json(
      { error: DEMO_CODE_MISSING_MESSAGE },
      { status: 401 }
    )
  }

  const limit = checkRateLimit(req, "escalate", 6)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${limit.retryAfterSec}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    )
  }

  const auth = verifyDemoCode(req, body.demoCode)
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 401 })
  }

  const rawAttacks = sanitizeAttacks(body.attacks)
  const sourceRunLabel =
    typeof body.sourceRunLabel === "string" && body.sourceRunLabel.trim()
      ? body.sourceRunLabel.trim().slice(0, 100)
      : "Current run"

  try {
    const pack = await generateEscalationPack(rawAttacks, sourceRunLabel)
    return NextResponse.json(pack, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate escalation pack."
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
