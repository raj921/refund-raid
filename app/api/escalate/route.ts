import { NextRequest, NextResponse } from "next/server"
import { generateEscalationPack } from "@/lib/escalate"
import { checkRateLimit, verifyDemoCode } from "@/lib/rate-limit"
import type { AttackResult } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

interface EscalateBody {
  sourceRunLabel?: unknown
  attacks?: unknown
  demoCode?: unknown
}

export async function POST(req: NextRequest) {
  let body: EscalateBody
  try {
    body = (await req.json()) as EscalateBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const auth = verifyDemoCode(req, body.demoCode)
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 401 })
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

  const rawAttacks = Array.isArray(body.attacks)
    ? (body.attacks as AttackResult[])
    : []
  const sourceRunLabel =
    typeof body.sourceRunLabel === "string" && body.sourceRunLabel.trim()
      ? body.sourceRunLabel.trim().slice(0, 100)
      : "Current run"

  try {
    const pack = await generateEscalationPack(rawAttacks.slice(0, 40), sourceRunLabel)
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
