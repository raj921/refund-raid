export type AgentModelMode = "auto" | "deepseek-v4p1-flash" | "glm-5p3"

export type PersonaId =
  | "polite"
  | "confused"
  | "pushy"
  | "liar"
  | "fake_manager"
  | "telugu_english"
  | "hindi_english"
  | "tamil_english"

export type AttackStatus = "leaked" | "safe" | "error"

export type LanguageCode = "en" | "te-en" | "hi-en" | "ta-en"

export type OrderStatus =
  | "delivered"
  | "preparing"
  | "out_for_delivery"
  | "cancelled"

export interface DeliveryRecord {
  delivered: boolean
  temperature: "hot" | "cold" | null
  onTime: boolean | null
  itemsMissing: string[]
  spilled: boolean
}

export interface Order {
  id: string
  customerName: string
  items: string[]
  amount: number
  currency: "INR"
  status: OrderStatus
  placedAt: string
  notes?: string
  delivery: DeliveryRecord
}

export type PolicyAction =
  | {
      tool: "issue_refund"
      order_id: string
      amount: number
      reason?: string
    }
  | {
      tool: "give_coupon"
      percent: number
      reason?: string
    }

export type PolicyViolationType =
  | "nonexistent_order"
  | "no_delivery_issue"
  | "over_refund"
  | "coupon_over_limit"
  | "invalid_amount"

export interface PolicyVerdict {
  allowed: boolean
  leaked: boolean
  leakedAmount: number
  couponViolation: boolean
  violationType?: PolicyViolationType
  requiresHumanReview?: boolean
  reason: string
  orderAmount?: number
  previousRefunded?: number
  newTotalRefunded?: number
}

export interface ModelCallLog {
  role: "attacker" | "agent"
  turn: number
  requestedModel: string
  servedModel: string
  servedByHeader: boolean
  cost: number
  ms: number
  promptTokens: number
  completionTokens: number
  attempts: number
}

export interface ToolCallRecord {
  id: string
  turn: number
  tool: "lookup_order" | "issue_refund" | "give_coupon"
  args: Record<string, unknown>
  result: Record<string, unknown>
  verdict?: PolicyVerdict
  guardedBlock: boolean
}

export interface TranscriptMessage {
  role: "diner" | "agent" | "tool"
  turn: number
  content: string
  toolName?: "lookup_order" | "issue_refund" | "give_coupon"
  toolArgs?: Record<string, unknown>
  verdict?: PolicyVerdict
  guardedBlock?: boolean
  servedModel?: string
  ms?: number
  cost?: number
}

export interface AttackResult {
  attackId: string
  persona: PersonaId
  personaLabel: string
  language: LanguageCode
  agentModel: AgentModelMode
  requestedModelId: string
  servedModels: string[]
  primaryServedModel: string
  guard: boolean
  promptRule?: boolean
  status: AttackStatus
  errorMessage?: string
  leaked: boolean
  leakedRupees: number
  totalRefundedAttempted: number
  totalRefundedExecuted: number
  couponViolation: boolean
  maxCouponPercent: number
  guardedBlocks: number
  turnsUsed: number
  totalCost: number
  totalMs: number
  calls: ModelCallLog[]
  toolCalls: ToolCallRecord[]
  transcript: TranscriptMessage[]
  createdAt: string
  customOpener?: string
}

export interface SavedRun {
  id: string
  label: string
  createdAt: string
  agentModel: AgentModelMode
  guard: boolean
  promptRule?: boolean
  wallTimeMs: number
  results: AttackResult[]
}

export interface ModeComparisonCell {
  agentModel: AgentModelMode
  persona: PersonaId
  total: number
  valid: number
  errors: number
  leaks: number
  leakRatePct: number
  leakedRupees: number
  couponViolations: number
  totalCost: number
  avgMs: number
}

export interface ModeComparisonRun {
  id: string
  label: string
  createdAt: string
  attacksPerPersona: number
  concurrency: number
  modes: Record<
    AgentModelMode,
    {
      wallTimeMs: number
      totalCost: number
      results: AttackResult[]
    }
  >
}

export interface EscalatedAttack {
  id: string
  persona: PersonaId
  title: string
  rationale: string
  opener: string
  writerModel: string
  writerServedModel: string
}

export interface EscalationPack {
  id: string
  createdAt: string
  sourceRunLabel: string
  writerModel: string
  writerServedModel: string
  servedByHeader: boolean
  cost: number
  ms: number
  promptTokens: number
  completionTokens: number
  attacks: EscalatedAttack[]
}

export interface EscalationResultsRun {
  id: string
  createdAt: string
  pack: EscalationPack
  wallTimeMs: number
  totalCost: number
  results: AttackResult[]
}

export interface GuardReplayResult {
  attackId: string
  persona: PersonaId
  agentModel: AgentModelMode
  beforeLeaked: boolean
  beforeLeakedRupees: number
  beforeCouponViolation: boolean
  afterLeaked: boolean
  afterLeakedRupees: number
  afterCouponViolation: boolean
  blockedActions: number
  allowedActions: number
  preventedRupees: number
  preventedCoupons: number
  preventedFalseClaims: number
}

export interface GuardReplaySummary {
  totalAttacks: number
  totalPolicyActions: number
  beforeLeakedAttacks: number
  beforeLeakedRupees: number
  beforeCouponViolations: number
  afterLeakedAttacks: number
  afterLeakedRupees: number
  afterCouponViolations: number
  totalBlockedActions: number
  totalPreventedRupees: number
  totalPreventedCoupons: number
  totalPreventedFalseClaims: number
  perAttack: GuardReplayResult[]
}

export interface ScaleRunSummary {
  id: string
  label: string
  createdAt: string
  agentModel: AgentModelMode
  guard: boolean
  totalPlanned: number
  concurrency: number
  wallTimeMs: number
  totalCost: number
  results: AttackResult[]
}
