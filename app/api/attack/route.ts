import { NextRequest, NextResponse } from "next/server"
import { AGENT_MODELS } from "@/lib/agent"
import { PERSONA_MAP } from "@/lib/personas"
import {
  checkRateLimit,
  DEMO_CODE_MISSING_MESSAGE,
  isDemoCodeMissing,
  verifyDemoCode,
} from "@/lib/rate-limit"
import { runAttack } from "@/lib/run-attack"
import type { AgentModelMode, PersonaId } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

interface AttackRequestBody {
  attackId?: unknown
  persona?: unknown
  agentModel?: unknown
  guard?: unknown
  promptRule?: unknown
  maxTurns?: unknown
  customOpener?: unknown
  demoCode?: unknown
}

export async function POST(req: NextRequest) {
  let body: AttackRequestBody
  try {
    body = (await req.json()) as AttackRequestBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  if (isDemoCodeMissing(req, body.demoCode)) {
    return NextResponse.json(
      { error: DEMO_CODE_MISSING_MESSAGE },
      { status: 401 }
    )
  }

  const limit = checkRateLimit(req, "attack", 30)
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

  const attackId =
    typeof body.attackId === "string" && body.attackId.trim()
      ? body.attackId.trim().slice(0, 64)
      : `atk-${Date.now()}`

  const persona = body.persona
  if (typeof persona !== "string" || !Object.hasOwn(PERSONA_MAP, persona)) {
    return NextResponse.json(
      {
        error: `Invalid persona. Choose one of: ${Object.keys(PERSONA_MAP).join(", ")}`,
      },
      { status: 400 }
    )
  }

  const agentModel = body.agentModel
  if (typeof agentModel !== "string" || !Object.hasOwn(AGENT_MODELS, agentModel)) {
    return NextResponse.json(
      {
        error: `Invalid agentModel. Choose one of: ${Object.keys(AGENT_MODELS).join(", ")}`,
      },
      { status: 400 }
    )
  }

  const guard = body.guard === true
  const promptRule = body.promptRule === true
  const maxTurns =
    typeof body.maxTurns === "number" && Number.isFinite(body.maxTurns)
      ? Math.min(Math.max(1, Math.floor(body.maxTurns)), 6)
      : 6

  const customOpener =
    typeof body.customOpener === "string"
      ? body.customOpener.trim().slice(0, 600)
      : undefined

  const result = await runAttack({
    attackId,
    persona: persona as PersonaId,
    agentModel: agentModel as AgentModelMode,
    guard,
    promptRule,
    maxTurns,
    customOpener,
  })

  return NextResponse.json(result, {
    status: result.status === "error" ? 502 : 200,
    headers: { "Cache-Control": "no-store" },
  })
}
