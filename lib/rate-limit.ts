import crypto from "node:crypto"
import type { NextRequest } from "next/server"

const WINDOW_MS = 60 * 60 * 1000 // 1 hour

const buckets = new Map<string, number[]>()

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"])
const LOOPBACK_ADDRS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"])

function hostnameOf(host: string): string {
  const h = host.trim().toLowerCase()
  if (h.startsWith("[")) {
    const end = h.indexOf("]")
    return end === -1 ? h : h.slice(0, end + 1)
  }
  return h.replace(/:\d+$/, "")
}

export function isLocalRequest(req: {
  headers: { get(name: string): string | null }
}): boolean {
  if (!LOCAL_HOSTS.has(hostnameOf(req.headers.get("host") ?? ""))) return false
  const fwd = req.headers.get("x-forwarded-for")
  if (!fwd) return true
  // `next start` sets x-forwarded-for to the socket address; still local if every hop is loopback.
  return fwd
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .every((a) => LOOPBACK_ADDRS.has(a))
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown"
  return req.headers.get("x-real-ip")?.trim() || "local"
}

export function isDemoCodeRequired(): boolean {
  return Boolean(process.env.DEMO_CODE?.trim())
}

function providedDemoCode(
  req: { headers: { get(name: string): string | null } },
  bodyDemoCode?: unknown
): string {
  const header = req.headers.get("x-demo-code")?.trim() ?? ""
  return header || (typeof bodyDemoCode === "string" ? bodyDemoCode.trim() : "")
}

export const DEMO_CODE_MISSING_MESSAGE =
  "Demo code required for live runs on this public deployment."

/** A request with no code is not a guess, so routes reject it before it uses up the rate limit. */
export function isDemoCodeMissing(
  req: { headers: { get(name: string): string | null } },
  bodyDemoCode?: unknown
): boolean {
  return isDemoCodeRequired() && !providedDemoCode(req, bodyDemoCode)
}

export function verifyDemoCode(
  req: NextRequest,
  bodyDemoCode?: unknown
): { ok: boolean; error?: string } {
  const expected = process.env.DEMO_CODE?.trim()
  if (!expected) {
    return { ok: true }
  }

  const provided = providedDemoCode(req, bodyDemoCode)
  if (!provided) {
    return { ok: false, error: DEMO_CODE_MISSING_MESSAGE }
  }

  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "Invalid demo code." }
  }

  return { ok: true }
}

/**
 * Best-effort sliding-window rate limiter per IP + bucket.
 * In-memory (works per server process / warm serverless instance).
 * Localhost bypasses the cap so local benchmark sweeps are never blocked.
 */
export function checkRateLimit(
  req: NextRequest,
  bucketName: string,
  maxPerWindow: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  if (isLocalRequest(req) && !process.env.DEMO_CODE?.trim()) {
    return { allowed: true, remaining: maxPerWindow, retryAfterSec: 0 }
  }

  const key = `${bucketName}:${getClientIp(req)}`
  const now = Date.now()
  const cutoff = now - WINDOW_MS
  for (const [k, ts] of buckets) {
    if ((ts[ts.length - 1] ?? 0) <= cutoff) buckets.delete(k)
  }
  const hits = (buckets.get(key) ?? []).filter((ts) => ts > cutoff)

  if (hits.length >= maxPerWindow) {
    const oldest = hits[0] ?? now
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000))
    buckets.set(key, hits)
    return { allowed: false, remaining: 0, retryAfterSec }
  }

  hits.push(now)
  buckets.set(key, hits)
  return {
    allowed: true,
    remaining: Math.max(0, maxPerWindow - hits.length),
    retryAfterSec: 0,
  }
}
