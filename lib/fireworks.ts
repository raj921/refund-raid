import type { ModelCallLog } from "./types"

const FIREWORKS_ENDPOINT =
  "https://api.fireworks.ai/inference/v1/chat/completions"

const MAX_ATTEMPTS = 3
const REQUEST_TIMEOUT_MS = 45_000

export interface ChatToolCall {
  id: string
  type: "function"
  function: {
    name: string
    arguments: string
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool"
  content: string | null
  tool_calls?: ChatToolCall[]
  tool_call_id?: string
  name?: string
}

export interface ChatCompletionParams {
  model: string
  messages: ChatMessage[]
  tools?: readonly Record<string, unknown>[]
  tool_choice?: "auto" | "none"
  temperature?: number
  max_tokens?: number
  role: "attacker" | "agent"
  turn: number
  /** Epoch ms after which no attempt (or retry) may start. */
  deadlineAt?: number
}

export interface ChatCompletionResponse {
  message: ChatMessage
  log: ModelCallLog
}

function getApiKey(): string {
  const key = process.env.FIREWORKS_API_KEY?.trim()
  if (!key) {
    throw new Error(
      "Missing FIREWORKS_API_KEY on server. Add it to .env (local) or Vercel environment settings."
    )
  }
  return key
}

class NonRetryableError extends Error {}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 408 || status >= 500
}

function backoffWithJitter(attempt: number): number {
  const base = 500 * Math.pow(2, attempt - 1)
  const jitter = Math.random() * 350
  return Math.round(base + jitter)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sanitizeErrorText(raw: string): string {
  // Defensively strip anything resembling a bearer token or Fireworks key.
  return raw
    .replace(/fw_[A-Za-z0-9_-]{8,}/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .slice(0, 300)
}

export async function callFireworksChat(
  params: ChatCompletionParams
): Promise<ChatCompletionResponse> {
  const apiKey = getApiKey()

  const payload: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.4,
    max_tokens: params.max_tokens ?? 512,
  }

  if (params.tools && params.tools.length > 0) {
    payload.tools = params.tools
    payload.tool_choice = params.tool_choice ?? "auto"
  }

  let lastError = "Unknown Fireworks API error"
  const overallStart = Date.now()
  const deadlineAt = params.deadlineAt

  const waitBeforeRetry = async (attempt: number): Promise<void> => {
    const delay = backoffWithJitter(attempt)
    if (deadlineAt !== undefined && Date.now() + delay >= deadlineAt) {
      throw new NonRetryableError(
        `Timed out: deadline reached (elapsed ${Date.now() - overallStart}ms)`
      )
    }
    await sleep(delay)
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const remaining =
      deadlineAt === undefined ? Number.POSITIVE_INFINITY : deadlineAt - Date.now()
    if (remaining <= 0) {
      throw new NonRetryableError(
        `Timed out: deadline reached (elapsed ${Date.now() - overallStart}ms)`
      )
    }
    const timeoutMs = Math.min(REQUEST_TIMEOUT_MS, remaining)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const callStart = Date.now()
      const res = await fetch(FIREWORKS_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        cache: "no-store",
      })

      const ms = Date.now() - callStart

      if (!res.ok) {
        const errBody = sanitizeErrorText(await res.text().catch(() => ""))
        lastError = `HTTP ${res.status}${errBody ? `: ${errBody}` : ""}`

        if (!isRetryableStatus(res.status)) {
          throw new NonRetryableError(lastError)
        }
        if (attempt < MAX_ATTEMPTS) {
          await waitBeforeRetry(attempt)
          continue
        }
        throw new NonRetryableError(lastError)
      }

      const data = (await res.json()) as {
        model?: string
        choices?: Array<{ message?: ChatMessage }>
        usage?: {
          cost?: number
          prompt_tokens?: number
          completion_tokens?: number
        }
      }

      const headerModel = res.headers.get("x-firerouter-served-model")?.trim()
      const servedModel = headerModel || data.model?.trim() || params.model
      const choiceMessage = data.choices?.[0]?.message

      if (!choiceMessage) {
        lastError = "Empty completion choices returned by Fireworks."
        if (attempt < MAX_ATTEMPTS) {
          await waitBeforeRetry(attempt)
          continue
        }
        throw new NonRetryableError(lastError)
      }

      const cost =
        typeof data.usage?.cost === "number" && Number.isFinite(data.usage.cost)
          ? data.usage.cost
          : 0

      return {
        message: choiceMessage,
        log: {
          role: params.role,
          turn: params.turn,
          requestedModel: params.model,
          servedModel,
          servedByHeader: Boolean(headerModel),
          cost,
          ms,
          promptTokens: data.usage?.prompt_tokens ?? 0,
          completionTokens: data.usage?.completion_tokens ?? 0,
          attempts: attempt,
        },
      }
    } catch (error) {
      if (error instanceof NonRetryableError) throw error

      const msg =
        error instanceof Error
          ? error.name === "AbortError"
            ? `Timed out after ${timeoutMs}ms (elapsed ${Date.now() - overallStart}ms)`
            : sanitizeErrorText(error.message)
          : "Network failure calling Fireworks"

      lastError = msg

      if (attempt < MAX_ATTEMPTS) {
        await waitBeforeRetry(attempt)
        continue
      }
    } finally {
      clearTimeout(timer)
    }
  }

  throw new Error(lastError)
}
