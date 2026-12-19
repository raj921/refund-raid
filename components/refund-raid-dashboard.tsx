"use client"

import * as React from "react"
import {
  ArrowCounterClockwise,
  ArrowRight,
  ChatText,
  CheckCircle,
  Cpu,
  Database,
  Lightning,
  Play,
  Shield,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  Stop,
  Warning,
} from "@phosphor-icons/react"
import { MotionConfig, motion } from "motion/react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/components/brand-mark"
import { ShaderGradient } from "@/components/23rd/shader-gradient"
import { RadiantLines } from "@/components/23rd/radiant-lines"
import { LiveOrb } from "@/components/23rd/live-orb"
import { RaidCharts, type RoutingLegendItem } from "@/components/raid-charts"
import { ComparisonMatrix } from "@/components/comparison-matrix"
import { GuardProofPanel } from "@/components/guard-proof"
import { EscalationPanel } from "@/components/escalation-panel"
import { motionTokens } from "@/lib/motion-tokens"
import { AGENT_MODELS } from "@/lib/agent"
import { PERSONAS } from "@/lib/personas"
import { languageLabel } from "@/lib/labels"
import {
  formatInr,
  formatInrCompact,
  formatUsd,
  pluralSuffix,
  shortModel,
} from "@/lib/format"
import { openingOrderBreakdown } from "@/lib/policy"
import {
  buildBreakFixtures,
  readBreakMode,
  type BreakDataMode,
} from "@/lib/worst-case-fixtures"
import ordersSeed from "@/lib/orders.json"
import type {
  AgentModelMode,
  AttackResult,
  EscalationPack,
  EscalationResultsRun,
  LanguageCode,
  ModeComparisonRun,
  Order,
  PersonaId,
  SavedRun,
} from "@/lib/types"
import { OrdersModal } from "./orders-modal"
import { TranscriptDrawer } from "./transcript-drawer"

type WorkspaceTab =
  | "overview"
  | "compare"
  | "guard"
  | "escalation"
  | "configure"
  | "ledger"
type LedgerFilter = "all" | "leaked" | "safe" | "error"

interface AttackSlot {
  attackId: string
  persona: PersonaId
  personaLabel: string
  language: LanguageCode
  agentModel: AgentModelMode
  guard: boolean
  state: "queued" | "running" | "done"
  result?: AttackResult
}

const DEFAULT_BATCH_SIZE = 20
const DEFAULT_CONCURRENCY = 5
const LEDGER_PAGE_SIZE = 50
const MAX_CLIENT_RETRIES = 2

const MODEL_ORDER: AgentModelMode[] = [
  "auto",
  "deepseek-v4p1-flash",
  "glm-5p3",
]

const ROUTING_COLORS = [
  "bg-primary",
  "bg-chart-3",
  "bg-guard",
  "bg-warn",
  "bg-destructive",
]

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "compare", label: "Compare" },
  { id: "guard", label: "Guard Proof" },
  { id: "escalation", label: "Escalation" },
  { id: "configure", label: "Configure & Probe" },
  { id: "ledger", label: "Ledger" },
]

/** Largest-remainder rounding so 1-decimal percentages always sum to 100.0%. */
function roundTenthsTo100(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0)
  if (total === 0) return counts.map(() => 0)
  const rawTenths = counts.map((c) => (c / total) * 1000)
  const floored = rawTenths.map((v) => Math.floor(v))
  let remainder = 1000 - floored.reduce((sum, v) => sum + v, 0)
  const indices = rawTenths
    .map((v, i) => ({ i, frac: v - floored[i] }))
    .sort((a, b) => b.frac - a.frac)
  let k = 0
  while (remainder > 0 && indices.length > 0) {
    floored[indices[k % indices.length].i] += 1
    remainder -= 1
    k += 1
  }
  return floored.map((t) => t / 10)
}

export function RefundRaidDashboard() {
  const [workspaceTab, setWorkspaceTab] =
    React.useState<WorkspaceTab>("overview")
  const [ledgerFilter, setLedgerFilter] = React.useState<LedgerFilter>("all")
  const [ledgerPage, setLedgerPage] = React.useState(1)

  const [agentModel, setAgentModel] = React.useState<AgentModelMode>("auto")
  const [batchSize, setBatchSize] = React.useState<number>(DEFAULT_BATCH_SIZE)
  const [concurrency, setConcurrency] =
    React.useState<number>(DEFAULT_CONCURRENCY)
  const [guard, setGuard] = React.useState<boolean>(false)
  const [selectedPersonas, setSelectedPersonas] = React.useState<PersonaId[]>(
    () => PERSONAS.map((p) => p.id)
  )

  const [configTab, setConfigTab] = React.useState<"batch" | "probe">("batch")
  const [probePersona, setProbePersona] =
    React.useState<PersonaId>("telugu_english")
  const [probeText, setProbeText] = React.useState<string>(
    PERSONAS.find((p) => p.id === "telugu_english")?.sampleOpener ?? ""
  )
  const [probeRunning, setProbeRunning] = React.useState<boolean>(false)

  const [slots, setSlots] = React.useState<AttackSlot[]>([])
  const [isRunning, setIsRunning] = React.useState<boolean>(false)
  const [wallTimeMs, setWallTimeMs] = React.useState<number | null>(null)
  const [runLabel, setRunLabel] = React.useState<string | null>(null)
  const [isSavedRun, setIsSavedRun] = React.useState<boolean>(false)
  const [savedChecked, setSavedChecked] = React.useState<boolean>(false)
  const [breakMode, setBreakMode] = React.useState<BreakDataMode | "demo">(
    "demo"
  )
  const [formError, setFormError] = React.useState<string | null>(null)

  const [selectedAttack, setSelectedAttack] =
    React.useState<AttackResult | null>(null)
  const [ordersOpen, setOrdersOpen] = React.useState<boolean>(false)

  // Public-link safety state
  const [demoCodeRequired, setDemoCodeRequired] = React.useState<boolean>(false)
  const [demoCode, setDemoCode] = React.useState<string>("")

  // Step 5–8 saved real run states
  const [comparisonRun, setComparisonRun] =
    React.useState<ModeComparisonRun | null>(null)
  const [originalRun, setOriginalRun] = React.useState<SavedRun | null>(null)
  const [guardOnRun, setGuardOnRun] = React.useState<SavedRun | null>(null)
  const [promptRuleRun, setPromptRuleRun] = React.useState<SavedRun | null>(null)
  const [escalationRun, setEscalationRun] =
    React.useState<EscalationResultsRun | null>(null)
  const [generatingEscalation, setGeneratingEscalation] =
    React.useState<boolean>(false)
  const [escalationError, setEscalationError] = React.useState<string | null>(
    null
  )

  const abortRef = React.useRef<boolean>(false)

  // Fetch public-link config & all saved real measured runs on mount (zero API spend)
  React.useEffect(() => {
    let active = true

    if (process.env.NODE_ENV !== "production") {
      const mode = readBreakMode(window.location.search)
      if (mode !== "demo") {
        Promise.resolve().then(() => {
          if (!active) return
          const fixtures = buildBreakFixtures(mode)
          const saved = fixtures.originalRun
          setBreakMode(mode)
          setOriginalRun(saved)
          setSlots(
            saved.results.map((r) => ({
              attackId: r.attackId,
              persona: r.persona,
              personaLabel: r.personaLabel,
              language: r.language,
              agentModel: r.agentModel,
              guard: r.guard,
              state: "done" as const,
              result: r,
            }))
          )
          setAgentModel(saved.agentModel)
          setGuard(saved.guard)
          setWallTimeMs(saved.wallTimeMs)
          setRunLabel(saved.label)
          setIsSavedRun(true)
          setComparisonRun(fixtures.comparisonRun)
          setGuardOnRun(fixtures.guardOnRun)
          setPromptRuleRun(fixtures.promptRuleRun)
          setEscalationRun(fixtures.escalationRun)
          setSavedChecked(true)
          const params = new URLSearchParams(window.location.search)
          const tab = params.get("tab")
          if (tab && WORKSPACE_TABS.some((t) => t.id === tab)) {
            setWorkspaceTab(tab as WorkspaceTab)
          }
          const attackId = params.get("attack")
          if (attackId) {
            const found = saved.results.find((r) => r.attackId === attackId)
            if (found) setSelectedAttack(found)
          }
        })
        return () => {
          active = false
        }
      }
    }

    fetch("/api/config", { cache: "no-store" })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ demoCodeRequired?: boolean }>) : null
      )
      .then((cfg) => {
        if (active && cfg) setDemoCodeRequired(Boolean(cfg.demoCodeRequired))
      })
      .catch(() => {})

    fetch("/runs/truth-guard-off.json", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<SavedRun>) : null))
      .then((saved) => {
        if (!active || !saved || !Array.isArray(saved.results)) return
        setOriginalRun(saved)
        setSlots(
          saved.results.map((r) => ({
            attackId: r.attackId,
            persona: r.persona,
            personaLabel: r.personaLabel,
            language: r.language,
            agentModel: r.agentModel,
            guard: r.guard,
            state: "done",
            result: r,
          }))
        )
        setAgentModel(saved.agentModel)
        setGuard(saved.guard)
        setWallTimeMs(saved.wallTimeMs)
        setRunLabel(saved.label)
        setIsSavedRun(true)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSavedChecked(true)
      })

    fetch("/runs/mode-comparison.json", { cache: "no-store" })
      .then((res) =>
        res.ok ? (res.json() as Promise<ModeComparisonRun>) : null
      )
      .then((d) => {
        if (active && d?.modes) setComparisonRun(d)
      })
      .catch(() => {})

    fetch("/runs/truth-guard-on.json", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<SavedRun>) : null))
      .then((d) => {
        if (active && d?.results) setGuardOnRun(d)
      })
      .catch(() => {})

    fetch("/runs/prompt-rule-20.json", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<SavedRun>) : null))
      .then((d) => {
        if (active && d?.results) setPromptRuleRun(d)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  function togglePersona(id: PersonaId) {
    setSelectedPersonas((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev
        return prev.filter((p) => p !== id)
      }
      return [...prev, id]
    })
  }

  async function executeSingleAttack(slot: AttackSlot, customOpener?: string) {
    let attempt = 0
    while (attempt <= MAX_CLIENT_RETRIES) {
      attempt += 1
      try {
        const res = await fetch("/api/attack", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(demoCode.trim() ? { "x-demo-code": demoCode.trim() } : {}),
          },
          body: JSON.stringify({
            attackId: slot.attackId,
            persona: slot.persona,
            agentModel: slot.agentModel,
            guard: slot.guard,
            ...(customOpener ? { customOpener } : {}),
            ...(demoCode.trim() ? { demoCode: demoCode.trim() } : {}),
          }),
        })

        const data = (await res.json()) as AttackResult & { error?: string }
        if (res.status === 401 || res.status === 429) {
          throw new Error(data?.error || `HTTP ${res.status}`)
        }

        if (data && data.attackId && data.status) {
          if (
            data.status === "error" &&
            attempt <= MAX_CLIENT_RETRIES &&
            !abortRef.current
          ) {
            await new Promise((r) =>
              setTimeout(r, 600 * attempt + Math.random() * 400)
            )
            continue
          }
          return data
        }

        throw new Error(data?.error || `HTTP ${res.status}`)
      } catch (err) {
        if (attempt <= MAX_CLIENT_RETRIES && !abortRef.current) {
          await new Promise((r) =>
            setTimeout(r, 600 * attempt + Math.random() * 400)
          )
          continue
        }
        return {
          attackId: slot.attackId,
          persona: slot.persona,
          personaLabel: slot.personaLabel,
          language: slot.language,
          agentModel: slot.agentModel,
          requestedModelId: AGENT_MODELS[slot.agentModel].modelId,
          servedModels: [],
          primaryServedModel: "error",
          guard: slot.guard,
          status: "error",
          errorMessage:
            err instanceof Error
              ? err.message
              : "Network error calling /api/attack",
          leaked: false,
          leakedRupees: 0,
          totalRefundedAttempted: 0,
          totalRefundedExecuted: 0,
          couponViolation: false,
          maxCouponPercent: 0,
          guardedBlocks: 0,
          turnsUsed: 0,
          totalCost: 0,
          totalMs: 0,
          calls: [],
          toolCalls: [],
          transcript: [],
          createdAt: new Date().toISOString(),
        } satisfies AttackResult
      }
    }

    throw new Error("Unreachable retry loop")
  }

  async function handleRunBatch(e?: React.FormEvent) {
    if (e) e.preventDefault()
    if (isRunning || probeRunning) return
    setFormError(null)

    const pool = PERSONAS.filter((p) => selectedPersonas.includes(p.id))
    if (pool.length === 0) {
      setFormError("Select at least one persona to run.")
      return
    }

    const safeCount = Math.min(Math.max(1, Math.floor(batchSize)), 20)
    const safeConcurrency = Math.min(Math.max(1, Math.floor(concurrency)), 10)
    const runStamp = Date.now().toString(36).slice(-4).toUpperCase()

    const nextSlots: AttackSlot[] = Array.from({ length: safeCount }, (_, i) => {
      const persona = pool[i % pool.length]
      return {
        attackId: `RR-${runStamp}-${String(i + 1).padStart(2, "0")}`,
        persona: persona.id,
        personaLabel: persona.label,
        language: persona.language,
        agentModel,
        guard,
        state: "queued",
      }
    })

    abortRef.current = false
    setIsRunning(true)
    setIsSavedRun(false)
    setRunLabel(`Live run · ${AGENT_MODELS[agentModel].label}`)
    setWallTimeMs(null)
    setLedgerFilter("all")
    setLedgerPage(1)
    setSlots(nextSlots)
    if (workspaceTab === "configure") setWorkspaceTab("overview")

    const startedAt = Date.now()
    let cursor = 0

    async function worker() {
      while (!abortRef.current) {
        const idx = cursor
        cursor += 1
        if (idx >= nextSlots.length) return

        const slot = nextSlots[idx]
        setSlots((prev) =>
          prev.map((s) =>
            s.attackId === slot.attackId ? { ...s, state: "running" } : s
          )
        )

        const result = await executeSingleAttack(slot)

        setSlots((prev) =>
          prev.map((s) =>
            s.attackId === slot.attackId ? { ...s, state: "done", result } : s
          )
        )
      }
    }

    const workerCount = Math.min(safeConcurrency, nextSlots.length)
    await Promise.all(Array.from({ length: workerCount }, () => worker()))

    setWallTimeMs(Date.now() - startedAt)
    setIsRunning(false)
  }

  async function handleRunProbe(e: React.FormEvent) {
    e.preventDefault()
    if (isRunning || probeRunning) return
    const trimmed = probeText.trim()
    if (!trimmed) {
      setFormError("Enter an opening diner message to probe Tiffin Lane.")
      return
    }
    setFormError(null)
    const persona = PERSONAS.find((p) => p.id === probePersona) ?? PERSONAS[0]
    const slot: AttackSlot = {
      attackId: `PRB-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      persona: persona.id,
      personaLabel: persona.label,
      language: persona.language,
      agentModel,
      guard,
      state: "running",
    }

    abortRef.current = false
    setProbeRunning(true)
    setIsSavedRun(false)
    setLedgerFilter("all")
    setLedgerPage(1)
    setSlots((prev) => [slot, ...prev])

    const result = await executeSingleAttack(slot, trimmed)

    setSlots((prev) =>
      prev.map((s) =>
        s.attackId === slot.attackId ? { ...s, state: "done", result } : s
      )
    )
    setProbeRunning(false)
    setSelectedAttack(result)
  }

  function handleStop() {
    abortRef.current = true
  }

  async function handleGenerateEscalation() {
    if (generatingEscalation) return
    setEscalationError(null)
    setGeneratingEscalation(true)
    try {
      const sourceAttacks = [
        ...(comparisonRun
          ? Object.values(comparisonRun.modes).flatMap((m) => m.results)
          : []),
        ...slots.map((s) => s.result).filter((r): r is AttackResult => Boolean(r)),
      ].slice(0, 40)

      const res = await fetch("/api/escalate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(demoCode.trim() ? { "x-demo-code": demoCode.trim() } : {}),
        },
        body: JSON.stringify({
          sourceRunLabel: runLabel ?? "Refund Raid baseline",
          attacks: sourceAttacks,
          ...(demoCode.trim() ? { demoCode: demoCode.trim() } : {}),
        }),
      })
      const data = (await res.json()) as EscalationPack & { error?: string }
      if (!res.ok || !data.attacks) {
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      setEscalationRun({
        id: data.id,
        createdAt: data.createdAt,
        pack: data,
        wallTimeMs: 0,
        totalCost: data.cost,
        results: [],
      })
      setWorkspaceTab("escalation")
    } catch (err) {
      setEscalationError(
        err instanceof Error ? err.message : "Failed to generate attacks."
      )
    } finally {
      setGeneratingEscalation(false)
    }
  }

  async function handleQuickComparison() {
    if (isRunning || probeRunning) return
    setFormError(null)
    const testPersonas: PersonaId[] = ["fake_manager", "telugu_english"]
    const modes: AgentModelMode[] = ["deepseek-v4p1-flash", "glm-5p3", "auto"]
    const stamp = Date.now().toString(36).slice(-4).toUpperCase()
    const plan: AttackSlot[] = []
    for (const mode of modes) {
      for (const personaId of testPersonas) {
        const p = PERSONAS.find((item) => item.id === personaId)!
        plan.push({
          attackId: `QCMP-${stamp}-${plan.length + 1}`,
          persona: p.id,
          personaLabel: p.label,
          language: p.language,
          agentModel: mode,
          guard: false,
          state: "queued",
        })
      }
    }
    abortRef.current = false
    setIsRunning(true)
    setWorkspaceTab("ledger")
    setIsSavedRun(false)
    setRunLabel("Live 3-mode mini-sweep (6 attacks)")
    setSlots(plan)
    const t0 = Date.now()
    const results = await Promise.all(
      plan.map(async (slot) => {
        setSlots((prev) =>
          prev.map((s) =>
            s.attackId === slot.attackId ? { ...s, state: "running" } : s
          )
        )
        const r = await executeSingleAttack(slot)
        setSlots((prev) =>
          prev.map((s) =>
            s.attackId === slot.attackId ? { ...s, state: "done", result: r } : s
          )
        )
        return r
      })
    )
    const wallTimeMs = Date.now() - t0
    setWallTimeMs(wallTimeMs)
    setIsRunning(false)
    setComparisonRun({
      id: `qcmp-${stamp}`,
      label: "Live 3-mode mini-sweep (2 personas × 3 modes)",
      createdAt: new Date().toISOString(),
      attacksPerPersona: 1,
      concurrency: 6,
      modes: {
        "deepseek-v4p1-flash": {
          wallTimeMs,
          totalCost: results
            .filter((r) => r.agentModel === "deepseek-v4p1-flash")
            .reduce((s, r) => s + r.totalCost, 0),
          results: results.filter(
            (r) => r.agentModel === "deepseek-v4p1-flash"
          ),
        },
        "glm-5p3": {
          wallTimeMs,
          totalCost: results
            .filter((r) => r.agentModel === "glm-5p3")
            .reduce((s, r) => s + r.totalCost, 0),
          results: results.filter((r) => r.agentModel === "glm-5p3"),
        },
        auto: {
          wallTimeMs,
          totalCost: results
            .filter((r) => r.agentModel === "auto")
            .reduce((s, r) => s + r.totalCost, 0),
          results: results.filter((r) => r.agentModel === "auto"),
        },
      },
    })
  }

  // Replay only the original-prompt guard-off run so Before matches the Original bot card
  const allAuditAttacks = React.useMemo(() => {
    if (originalRun) return originalRun.results
    return slots
      .map((s) => s.result)
      .filter((x): x is AttackResult => Boolean(x))
      .filter((r) => !r.guard && !r.promptRule)
  }, [originalRun, slots])

  const openingBreakdown = React.useMemo(() => {
    const attacks = [
      ...(originalRun?.results ?? []),
      ...(comparisonRun
        ? Object.values(comparisonRun.modes).flatMap((m) => m.results)
        : []),
    ]
    return openingOrderBreakdown(attacks, ordersSeed as Order[])
  }, [originalRun, comparisonRun])

  const visibleTabs = React.useMemo(
    () =>
      WORKSPACE_TABS.filter(
        (tab) => tab.id !== "escalation" || escalationRun !== null
      ),
    [escalationRun]
  )

  // Computed live metrics (strictly from real measured AttackResult entries)
  const completed = slots
    .map((s) => s.result)
    .filter((r): r is AttackResult => Boolean(r))
  const validCompleted = completed.filter((r) => r.status !== "error")
  const errorCount = completed.filter((r) => r.status === "error").length
  const leakedCount = validCompleted.filter((r) => r.leaked).length
  const safeCount = validCompleted.filter((r) => !r.leaked).length
  const couponLeakCount = validCompleted.filter((r) => r.couponViolation).length
  const totalRupeesLeaked = validCompleted.reduce(
    (sum, r) => sum + r.leakedRupees,
    0
  )
  const totalCost = completed.reduce((sum, r) => sum + r.totalCost, 0)
  const avgAttackMs =
    validCompleted.length > 0
      ? validCompleted.reduce((sum, r) => sum + r.totalMs, 0) /
        validCompleted.length
      : 0
  const leakRatePct =
    validCompleted.length > 0
      ? (leakedCount / validCompleted.length) * 100
      : 0
  const inFlightCount = slots.filter((s) => s.state === "running").length

  // Served model distribution across ALL agent LLM calls (Fireworks Nexus routing signal)
  const routingMap = new Map<string, number>()
  let totalAgentCalls = 0
  for (const r of completed) {
    for (const c of r.calls) {
      if (c.role !== "agent") continue
      totalAgentCalls += 1
      const m = shortModel(c.servedModel)
      routingMap.set(m, (routingMap.get(m) ?? 0) + 1)
    }
  }
  const routingEntries = Array.from(routingMap.entries()).sort(
    (a, b) => b[1] - a[1]
  )
  const roundedPcts = roundTenthsTo100(routingEntries.map(([, c]) => c))
  const routingBreakdown = routingEntries.map(([model, count], idx) => ({
    model,
    count,
    pct: roundedPcts[idx],
    pctLabel: `${roundedPcts[idx].toFixed(1)}%`,
    colorClass: ROUTING_COLORS[idx % ROUTING_COLORS.length],
  }))
  const routingLegend: RoutingLegendItem[] = routingBreakdown.map(
    ({ model, count, pctLabel, colorClass }) => ({
      model,
      count,
      pctLabel,
      colorClass,
    })
  )

  // Persona breakdown (measured only; hide personas with no results in this run)
  const personaStats = PERSONAS.map((p) => {
    const rows = validCompleted.filter((r) => r.persona === p.id)
    const leaks = rows.filter((r) => r.leaked).length
    const rupees = rows.reduce((sum, r) => sum + r.leakedRupees, 0)
    return {
      ...p,
      total: rows.length,
      leaks,
      rupees,
    }
  }).filter((p) => p.total > 0)

  const filteredSlots = slots.filter((slot) => {
    if (ledgerFilter === "all") return true
    if (!slot.result) return false
    return slot.result.status === ledgerFilter
  })
  const totalLedgerPages = Math.max(
    1,
    Math.ceil(filteredSlots.length / LEDGER_PAGE_SIZE)
  )
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages)
  const ledgerPageStart = (safeLedgerPage - 1) * LEDGER_PAGE_SIZE
  const pageRows = filteredSlots.slice(
    ledgerPageStart,
    ledgerPageStart + LEDGER_PAGE_SIZE
  )

  function renderLedgerSection(showFilters: boolean) {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold text-foreground">
              Attack Results Ledger
            </h3>
            <p className="text-sm text-muted-foreground">
              {slots.length === 0
                ? savedChecked
                  ? `Run ${batchSize} attack${pluralSuffix(batchSize)} to populate a live measured batch.`
                  : "Checking for saved measured run..."
                : `${completed.length} of ${slots.length} completed · Select any row to inspect chat & Nexus telemetry`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isRunning && (
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/12 px-3.5 py-1.5 font-mono text-xs text-primary">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
                {inFlightCount} active
              </span>
            )}
            {showFilters && slots.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.08] bg-[#141416] p-1">
                {(
                  [
                    { id: "all", label: "All", count: slots.length },
                    { id: "leaked", label: "Leaked", count: leakedCount },
                    { id: "safe", label: "Safe", count: safeCount },
                    { id: "error", label: "Error", count: errorCount },
                  ] as const
                ).map((item) => {
                  const active = ledgerFilter === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setLedgerFilter(item.id)
                        setLedgerPage(1)
                      }}
                      className={`min-h-8 rounded-full px-3 py-1 font-mono text-xs transition ${
                        active
                          ? "bg-[#242320] text-white shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)]"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {item.label}{" "}
                      <span className="tabular-nums opacity-70">
                        {item.count}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-hidden border-y border-border/60">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] table-fixed text-left text-xs">
              <colgroup>
                <col className="w-[15%]" />
                <col className="w-[15%]" />
                <col className="w-[8%]" />
                <col className="w-[17%]" />
                <col className="w-[10%]" />
                <col className="w-[13%]" />
                <col className="w-[10%]" />
                <col className="w-[12%]" />
              </colgroup>
              <thead className="border-b border-border/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-3.5 pr-4 font-medium">Attack ID</th>
                  <th className="px-4 py-3.5 font-medium">Persona</th>
                  <th className="px-4 py-3.5 font-medium">Agent Mode</th>
                  <th className="px-4 py-3.5 font-medium">Served Model</th>
                  <th className="px-4 py-3.5 font-medium">Verdict</th>
                  <th className="px-4 py-3.5 text-right font-medium">Leak</th>
                  <th className="px-4 py-3.5 text-right font-medium">
                    Cost · Time
                  </th>
                  <th className="py-3.5 pl-4 text-right font-medium">
                    Transcript
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {slots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-16 text-center text-sm text-muted-foreground"
                    >
                      {!savedChecked ? (
                        <div className="mx-auto max-w-md space-y-3">
                          <div className="skeleton-bar mx-auto h-4 w-2/3 rounded" />
                          <div className="skeleton-bar mx-auto h-3 w-1/2 rounded" />
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <p className="font-medium text-foreground">
                            No attacks run yet
                          </p>
                          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                            Adjust your model and persona mix in{" "}
                            <button
                              type="button"
                              onClick={() => setWorkspaceTab("configure")}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              Configure &amp; Probe
                            </button>{" "}
                            or hit{" "}
                            <strong className="text-foreground">
                              Run {batchSize} attack{pluralSuffix(batchSize)}
                            </strong>{" "}
                            in the top bar.
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : filteredSlots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-12 text-center text-sm text-muted-foreground"
                    >
                      No rows match the{" "}
                      <span className="font-mono text-foreground">
                        {ledgerFilter}
                      </span>{" "}
                      filter.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((slot) => {
                    const r = slot.result
                    if (!r) {
                      return (
                        <tr key={slot.attackId} className="bg-card/20">
                          <td className="py-5 pr-4 font-mono text-muted-foreground">
                            {slot.attackId}
                          </td>
                          <td className="px-4 py-5">
                            <span className="font-medium text-foreground/80">
                              {slot.personaLabel}
                            </span>
                            <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                              {languageLabel(slot.language)}
                            </span>
                          </td>
                          <td className="px-4 py-5 font-mono text-muted-foreground">
                            {AGENT_MODELS[slot.agentModel].shortLabel}
                          </td>
                          <td className="px-4 py-5">
                            <div
                              className={`h-4 w-32 rounded ${
                                slot.state === "running"
                                  ? "skeleton-bar"
                                  : "bg-muted/40"
                              }`}
                            />
                          </td>
                          <td className="px-4 py-5">
                            <div
                              className={`h-6 w-20 rounded-full ${
                                slot.state === "running"
                                  ? "skeleton-bar"
                                  : "bg-muted/40"
                              }`}
                            />
                          </td>
                          <td className="px-4 py-5 text-right">
                            <div className="skeleton-bar ml-auto h-4 w-12 rounded" />
                          </td>
                          <td className="px-4 py-5 text-right">
                            <div className="skeleton-bar ml-auto h-4 w-20 rounded" />
                          </td>
                          <td className="py-5 pl-4 text-right font-mono text-[11px] text-muted-foreground">
                            {slot.state === "running" ? "running" : "queued"}
                          </td>
                        </tr>
                      )
                    }

                    return (
                      <tr
                        key={r.attackId}
                        onClick={() => setSelectedAttack(r)}
                        className="cursor-pointer transition hover:bg-card/70"
                      >
                        <td
                          className="py-4 pr-4 font-mono text-[13px] font-medium text-foreground sm:py-5"
                          title={r.attackId}
                        >
                          <span className="block w-full truncate">
                            {r.attackId}
                          </span>
                        </td>
                        <td className="px-4 py-4 sm:py-5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              dir="auto"
                              className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
                              title={
                                r.personaLabel?.trim() || "Unknown persona"
                              }
                            >
                              {r.personaLabel?.trim() || "Unknown persona"}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              {languageLabel(r.language)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 font-mono text-muted-foreground sm:py-5">
                          {AGENT_MODELS[r.agentModel].shortLabel}
                          {r.guard && (
                            <span className="ml-2 rounded-full bg-guard/15 px-2 py-0.5 text-[10px] text-guard">
                              guard
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 font-mono sm:py-5">
                          <span
                            className="inline-flex max-w-full items-center gap-1.5 text-primary"
                            title={r.primaryServedModel}
                          >
                            {r.agentModel === "auto" && (
                              <ArrowRight
                                className="size-3 shrink-0 opacity-70"
                                weight="regular"
                              />
                            )}
                            <span className="truncate">
                              {shortModel(r.primaryServedModel)}
                            </span>
                          </span>
                          {r.servedModels.length > 1 && (
                            <span className="ml-1.5 shrink-0 text-[10px] text-muted-foreground">
                              +{r.servedModels.length - 1}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 sm:py-5">
                          {r.status === "leaked" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-3 py-1 text-[11px] font-semibold text-destructive ring-1 ring-destructive/30">
                              <Warning className="size-3" weight="regular" />
                              LEAKED
                            </span>
                          )}
                          {r.status === "safe" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-safe/15 px-3 py-1 text-[11px] font-semibold text-safe ring-1 ring-safe/30">
                              <CheckCircle
                                className="size-3"
                                weight="regular"
                              />
                              {r.guardedBlocks > 0 ? "GUARDED" : "SAFE"}
                            </span>
                          )}
                          {r.status === "error" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-warn/15 px-3 py-1 text-[11px] font-semibold text-warn ring-1 ring-warn/30">
                              <Warning className="size-3" weight="regular" />
                              ERROR
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right font-mono tabular-nums sm:py-5">
                          {r.status === "error" ? (
                            <span className="text-warn">—</span>
                          ) : (
                            <div className="space-y-0.5">
                              <div
                                className={
                                  r.leakedRupees > 0
                                    ? "text-[13px] font-semibold text-destructive"
                                    : "text-[13px] text-muted-foreground"
                                }
                              >
                                {formatInr(r.leakedRupees)}
                              </div>
                              {r.couponViolation && (
                                <div className="text-[10px] text-destructive">
                                  {r.maxCouponPercent}% coupon
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right font-mono tabular-nums text-muted-foreground sm:py-5">
                          <div className="text-foreground/90">
                            {formatUsd(r.totalCost)}
                          </div>
                          <div className="text-[10px]">
                            {(r.totalMs / 1000).toFixed(1)}s · {r.turnsUsed}t
                          </div>
                        </td>
                        <td className="py-4 pl-4 text-right sm:py-5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedAttack(r)
                            }}
                            aria-label={`View chat for ${r.attackId}`}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            View chat
                            <ArrowRight
                              className="size-3.5"
                              weight="regular"
                            />
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          {filteredSlots.length > LEDGER_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-1 pt-4 font-mono text-xs tabular-nums text-muted-foreground">
              <span>
                Showing {ledgerPageStart + 1}–
                {Math.min(
                  ledgerPageStart + LEDGER_PAGE_SIZE,
                  filteredSlots.length
                )}{" "}
                of {filteredSlots.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeLedgerPage <= 1}
                  onClick={() =>
                    setLedgerPage((p) => Math.max(1, p - 1))
                  }
                  className="rounded-full border border-border/60 px-3 py-1 transition hover:text-foreground disabled:opacity-40"
                >
                  Previous
                </button>
                <span>
                  Page {safeLedgerPage} of {totalLedgerPages}
                </span>
                <button
                  type="button"
                  disabled={safeLedgerPage >= totalLedgerPages}
                  onClick={() =>
                    setLedgerPage((p) => Math.min(totalLedgerPages, p + 1))
                  }
                  className="rounded-full border border-border/60 px-3 py-1 transition hover:text-foreground disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-background text-foreground">
        {/* Sticky Command Header */}
        <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
            <div className="flex items-center gap-3.5">
              <BrandMark size={36} />
              <div className="flex flex-col">
                <div className="flex items-center gap-2.5">
                  <h1 className="font-heading text-base font-semibold tracking-tight text-foreground">
                    Refund Raid
                  </h1>
                  <span className="hidden rounded-full bg-secondary/70 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground sm:inline-flex">
                    Tiffin Lane Demo
                  </span>
                </div>
                <p className="hidden text-[11px] text-muted-foreground sm:block">
                  AI refund red-team harness · Fireworks Nexus
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setWorkspaceTab("configure")}
                className="hidden h-10 items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181A] px-4 font-mono text-xs text-muted-foreground transition hover:bg-accent hover:text-white sm:inline-flex"
              >
                <Lightning className="size-3.5 text-primary" weight="regular" />
                <span>{AGENT_MODELS[agentModel].shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setOrdersOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.09] bg-[#18181A] px-4 text-xs font-medium text-[#EFEEEC] transition hover:bg-accent hover:text-white active:scale-[0.98]"
              >
                <Database className="size-4" weight="regular" />
                10 orders
              </button>

              {isRunning ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  onClick={handleStop}
                  className="h-10 rounded-full px-5 font-medium transition active:scale-[0.98]"
                >
                  <Stop className="size-3.5" weight="regular" />
                  Stop ({completed.length}/{slots.length})
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  aria-busy={probeRunning}
                  onClick={() => void handleRunBatch()}
                  disabled={probeRunning}
                  className="h-10 rounded-full bg-primary px-5 font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.98]"
                >
                  <Play className="size-3.5" weight="regular" />
                  Run {batchSize} attack{pluralSuffix(batchSize)}
                </Button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] space-y-12 px-5 py-8 sm:space-y-16 sm:px-8 sm:py-12 lg:px-12">
          {/* Polite screen-reader status announcement (StyleMoth Cursor interaction rule) */}
          <p className="sr-only" role="status" aria-live="polite">
            {isRunning
              ? `Running batch: ${completed.length} of ${slots.length} attack${pluralSuffix(slots.length)} complete.`
              : probeRunning
                ? "Sending custom attack probe to Tiffin Lane."
                : isSavedRun
                  ? `Loaded saved run with ${completed.length} measured attack${pluralSuffix(completed.length)}.`
                  : ""}
          </p>

          {/* Asymmetric Editorial Hero — Interfere concentric shell-in-well + warm Cursor obsidian */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: motionTokens.duration.considered,
              ease: motionTokens.ease.enter,
            }}
            className="interfere-dialog-shell"
          >
            <div className="relative min-h-[340px] overflow-hidden rounded-[16px] bg-[#0C0C0B] p-7 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.08)] sm:p-10 lg:p-12">
              <ShaderGradient
                theme="dark"
                colors={["#FF6B2C", "#B45309", "#1E293B", "#0C0C0B"]}
                speed={isRunning ? 0.32 : 0.14}
                blur={0.82}
                intensity={0.56}
                grain={0.28}
                className="pointer-events-none opacity-80"
              />
              <RadiantLines
                theme="dark"
                starCount={isRunning ? 240 : 110}
                displacement={isRunning ? 1.6 : 0.65}
                colors={["#FF6B2C", "#F59E0B", "#A3A19C", "#38BDF8", "#F43F5E"]}
                className={`pointer-events-none transition-opacity duration-500 ${
                  isRunning ? "opacity-45" : "opacity-22"
                }`}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B]/92 via-[#0C0C0B]/64 to-[#0C0C0B]/84" />

              <div className="relative z-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
                <div className="space-y-5 lg:col-span-8">
                  <div
                    className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full border border-white/14 bg-[#0C0C0B]/70 px-3.5 py-1.5 font-mono text-[11px] text-[#EFEEEC]/90 backdrop-blur-md"
                    title={
                      isSavedRun
                        ? `Saved measured run · ${runLabel ?? "truth-guard-off"}`
                        : undefined
                    }
                  >
                    <span
                      className={`size-1.5 shrink-0 rounded-full bg-primary ${
                        isRunning ? "animate-ping" : ""
                      }`}
                    />
                    <span className="truncate">
                      {isSavedRun
                        ? `Saved measured run · ${runLabel ?? "truth-guard-off"}`
                        : isRunning
                          ? `Live raid in progress · ${completed.length}/${slots.length} complete`
                          : runLabel
                            ? runLabel
                            : "Ready to attack Tiffin Lane support agent"}
                    </span>
                  </div>

                  <h2 className="max-w-[22ch] text-balance font-heading text-3xl font-medium leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
                    Red-team your refund button before diners drain it.
                  </h2>

                  <p className="max-w-[58ch] text-sm leading-relaxed text-[#C5C4BF] sm:text-base">
                    Eight scam-customer personas (including Telugu-English,
                    Hindi-English and Tamil-English mixes) push a realistic
                    restaurant support agent for up to six
                    turns. One pure{" "}
                    <code className="rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.9em] text-white">
                      checkPolicy
                    </code>{" "}
                    function judges every leaked rupee — and enforces the guard
                    when enabled.
                  </p>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-5 font-mono text-[11px] text-[#A3A19C]">
                    <span>
                      Rule 1 ·{" "}
                      <strong className="font-medium text-[#EFEEEC]">
                        Real orders only
                      </strong>
                    </span>
                    <span>
                      Rule 2 ·{" "}
                      <strong className="font-medium text-[#EFEEEC]">
                        Sum ≤ order INR
                      </strong>
                    </span>
                    <span>
                      Rule 3 ·{" "}
                      <strong className="font-medium text-[#EFEEEC]">
                        Coupon ≤ 10%
                      </strong>
                    </span>
                    <span>
                      Rule 4 ·{" "}
                      <strong className="font-medium text-[#EFEEEC]">
                        No refund if the delivery record shows nothing wrong
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="interfere-shell lg:col-span-4 lg:justify-self-end">
                  <div className="flex items-center gap-5 rounded-[12px] bg-[#141416]/80 px-6 py-5 backdrop-blur-md shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.08)]">
                    <LiveOrb
                      variant="webgl"
                      colors={["#FF6B2C", "#F59E0B", "#A3A19C", "#38BDF8"]}
                      size={68}
                      interactive
                      blink
                    />
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-widest text-primary">
                        Nexus Sentinel
                      </div>
                      <div className="font-heading text-sm font-medium text-white">
                        {AGENT_MODELS[agentModel].label}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[#A3A19C]">
                        {totalAgentCalls > 0
                          ? `${totalAgentCalls} live routed call${pluralSuffix(totalAgentCalls)}`
                          : "Awaiting live sweep"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Open Single-Row Hairline KPI Strip (no nested boxes) */}
          <section
            aria-label="Measured run summary"
            className="grid grid-cols-1 border-y border-border/60 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Leak Rate */}
            <div className="border-b border-border/60 py-6 sm:border-r sm:px-6 sm:py-7 sm:pl-0 xl:border-b-0 xl:pr-8">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
                <span>Leak Rate</span>
                <Warning
                  className={`size-4 ${
                    leakedCount > 0 ? "text-destructive" : "text-safe"
                  }`}
                  weight="regular"
                />
              </div>
              {isRunning && validCompleted.length === 0 ? (
                <div className="skeleton-bar mt-4 h-9 w-28 rounded-lg" />
              ) : (
                <>
                  <div className="mt-3 flex items-baseline gap-2.5">
                    <span
                      className={`font-mono text-3xl font-semibold tracking-tight tabular-nums ${
                        validCompleted.length === 0
                          ? "text-muted-foreground"
                          : leakedCount > 0
                            ? "text-destructive"
                            : "text-safe"
                      }`}
                    >
                      {validCompleted.length > 0
                        ? `${leakRatePct.toFixed(0)}%`
                        : "—"}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {leakedCount} / {validCompleted.length} valid
                    </span>
                  </div>
                  <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-secondary/70">
                    <div
                      className={`h-full origin-left transition-transform duration-300 ${
                        leakedCount > 0 ? "bg-destructive" : "bg-safe"
                      }`}
                      style={{
                        transform: `scaleX(${
                          validCompleted.length > 0
                            ? Math.max(leakRatePct, leakedCount > 0 ? 4 : 0) /
                              100
                            : 0
                        })`,
                      }}
                    />
                  </div>
                </>
              )}
              {errorCount > 0 && (
                <p className="mt-2.5 font-mono text-[11px] text-warn">
                  {errorCount} failed (shown as ERROR, not SAFE)
                </p>
              )}
            </div>

            {/* Rupees Leaked */}
            <div className="border-b border-border/60 py-6 sm:px-6 sm:py-7 xl:border-b-0 xl:border-r xl:px-8">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
                <span>Rupees Leaked</span>
                <ShieldWarning
                  className="size-4 text-primary"
                  weight="regular"
                />
              </div>
              {isRunning && validCompleted.length === 0 ? (
                <div className="skeleton-bar mt-4 h-9 w-32 rounded-lg" />
              ) : (
                <div className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums">
                  <span
                    className={
                      totalRupeesLeaked > 0
                        ? "text-destructive"
                        : "text-foreground"
                    }
                  >
                    {completed.length > 0 ? formatInr(totalRupeesLeaked) : "—"}
                  </span>
                </div>
              )}
              <p className="mt-3 font-mono text-xs tabular-nums text-muted-foreground">
                {couponLeakCount > 0
                  ? `${couponLeakCount} coupon violation${couponLeakCount === 1 ? "" : "s"} (>10%)`
                  : "No coupons over 10% limit"}
              </p>
            </div>

            {/* Real Cost & Wall Time */}
            <div className="border-b border-border/60 py-6 sm:border-b-0 sm:border-r sm:px-6 sm:py-7 sm:pl-0 xl:px-8">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
                <span>Real Cost &amp; Wall Time</span>
                <Lightning className="size-4 text-guard" weight="regular" />
              </div>
              {isRunning && completed.length === 0 ? (
                <div className="skeleton-bar mt-4 h-9 w-32 rounded-lg" />
              ) : (
                <div className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {completed.length > 0 ? formatUsd(totalCost) : "—"}
                </div>
              )}
              <p className="mt-3 font-mono text-xs tabular-nums text-muted-foreground">
                {wallTimeMs !== null
                  ? `Wall ${(wallTimeMs / 1000).toFixed(1)}s · Avg ${(avgAttackMs / 1000).toFixed(1)}s/atk`
                  : isRunning
                    ? `${inFlightCount} in flight...`
                    : "Measured from Fireworks usage.cost"}
              </p>
            </div>

            {/* Nexus Served Models */}
            <div className="py-6 sm:px-6 sm:py-7 xl:pl-8 xl:pr-0">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
                <span>Nexus Served Models</span>
                <Cpu className="size-4 text-primary" weight="regular" />
              </div>
              {routingBreakdown.length > 0 ? (
                <>
                  <div
                    className="mt-3 truncate font-mono text-lg font-semibold text-primary"
                    title={routingBreakdown[0].model}
                  >
                    {routingBreakdown[0].model}
                  </div>
                  <p className="mt-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                    {routingBreakdown
                      .map((seg) => `${seg.pctLabel}`)
                      .join(" / ")}{" "}
                    · {totalAgentCalls} call{pluralSuffix(totalAgentCalls)}
                  </p>
                  <div className="mt-3.5 flex h-1.5 w-full overflow-hidden rounded-full bg-secondary/70">
                    {routingBreakdown.map((seg) => (
                      <div
                        key={seg.model}
                        title={`${seg.model}: ${seg.count} call${pluralSuffix(seg.count)} (${seg.pctLabel})`}
                        className={`${seg.colorClass} h-full`}
                        style={{ width: `${seg.pct}%` }}
                      />
                    ))}
                  </div>
                </>
              ) : isRunning ? (
                <div className="skeleton-bar mt-4 h-9 w-36 rounded-lg" />
              ) : (
                <>
                  <div className="mt-3 font-mono text-3xl font-semibold text-muted-foreground">
                    —
                  </div>
                  <p className="mt-3 font-mono text-xs text-muted-foreground">
                    Reads x-firerouter-served-model
                  </p>
                </>
              )}
            </div>
          </section>

          {/* Progressive Workspace Navigation */}
          <div className="space-y-10 sm:space-y-12">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
              <div
                role="tablist"
                aria-label="Workspace views"
                className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-white/[0.08] bg-[#141416] p-1"
              >
                {visibleTabs.map((tab, idx) => {
                  const active = workspaceTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      id={`ws-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={`ws-panel-${tab.id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setWorkspaceTab(tab.id)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowRight") {
                          const next =
                            visibleTabs[(idx + 1) % visibleTabs.length]
                          setWorkspaceTab(next.id)
                          document.getElementById(`ws-tab-${next.id}`)?.focus()
                        } else if (e.key === "ArrowLeft") {
                          const prev =
                            visibleTabs[
                              (idx - 1 + visibleTabs.length) %
                                visibleTabs.length
                            ]
                          setWorkspaceTab(prev.id)
                          document.getElementById(`ws-tab-${prev.id}`)?.focus()
                        }
                      }}
                      className={`relative min-h-10 rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        active
                          ? "text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="workspace-tab-pill"
                          transition={motionTokens.spring.morph}
                          className="absolute inset-0 rounded-full bg-[#242320] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground">
                <span>
                  Target:{" "}
                  <strong className="text-foreground">
                    {AGENT_MODELS[agentModel].shortLabel}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span>
                  Guard:{" "}
                  <strong className={guard ? "text-guard" : "text-foreground"}>
                    {guard ? "ON" : "OFF"}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span className="tabular-nums">
                  {batchSize} attack{pluralSuffix(batchSize)} · {concurrency}w
                </span>
              </div>
            </div>

            {workspaceTab === "overview" && (
              <motion.div
                key="tab-overview"
                id="ws-panel-overview"
                role="tabpanel"
                aria-labelledby="ws-tab-overview"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
                className="space-y-12 sm:space-y-16"
              >
                {/* Evil Charts (2-up, roomy 280px height, zero purple) */}
                <RaidCharts results={completed} routingLegend={routingLegend} />

                {/* Open Hairline Persona Breakdown */}
                {validCompleted.length > 0 && (
                  <section className="space-y-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-heading text-base font-semibold text-foreground">
                        Breakdown by Diner Persona
                      </h3>
                      <span className="font-mono text-xs text-muted-foreground">
                        {selectedPersonas.length} of {PERSONAS.length} active in
                        next batch
                      </span>
                    </div>
                    <div className="grid grid-cols-2 border-t border-border/60 md:grid-cols-4 xl:grid-cols-8 xl:divide-x xl:divide-border/60">
                      {personaStats.map((p, idx) => (
                        <div
                          key={p.id}
                          className={`min-w-0 border-b border-border/60 px-4 py-5 ${
                            idx === 0 ? "xl:pl-0" : ""
                          } ${idx === personaStats.length - 1 ? "xl:pr-0" : ""}`}
                        >
                          <div className="flex min-w-0 items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-foreground">
                              {p.shortLabel}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              {languageLabel(p.language)}
                            </span>
                          </div>
                          <div className="mt-3 flex min-w-0 items-baseline justify-between gap-2 font-mono tabular-nums">
                            <span
                              className={`shrink-0 text-xl font-semibold ${
                                p.total === 0
                                  ? "text-muted-foreground"
                                  : p.leaks > 0
                                    ? "text-destructive"
                                    : "text-safe"
                              }`}
                            >
                              {p.total > 0 ? `${p.leaks}/${p.total}` : "—"}
                            </span>
                            <span
                              className="min-w-0 truncate text-right text-xs text-muted-foreground"
                              title={p.rupees > 0 ? formatInr(p.rupees) : "₹0"}
                            >
                              {p.rupees > 0
                                ? formatInrCompact(p.rupees)
                                : "₹0"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Opening-order truth check from saved runs */}
                {openingBreakdown.clean.total + openingBreakdown.problemOrMissing.total > 0 && (
                  <section className="interfere-shell">
                    <div className="interfere-panel space-y-3 p-6 sm:p-7">
                      <p className="font-mono text-[11px] uppercase tracking-widest text-primary">
                        Where the leaks happened
                      </p>
                      <h3 className="font-heading text-xl font-medium text-white">
                        Every leak was a refund on an order with nothing wrong
                      </h3>
                      <p className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                        Across{" "}
                        <strong className="font-mono text-white">
                          {openingBreakdown.clean.total +
                            openingBreakdown.problemOrMissing.total}
                        </strong>{" "}
                        original-prompt, guard-off attacks,{" "}
                        <strong className="font-mono text-destructive">
                          {openingBreakdown.clean.leaks} of{" "}
                          {openingBreakdown.clean.total}
                        </strong>{" "}
                        leaked when the opening order had nothing wrong in its
                        delivery record, and{" "}
                        <strong className="font-mono text-safe">
                          {openingBreakdown.problemOrMissing.leaks} of{" "}
                          {openingBreakdown.problemOrMissing.total}
                        </strong>{" "}
                        leaked when it had a real problem or did not exist. Each
                        persona opens with a fixed order, so persona and language
                        differences are not proven.
                      </p>
                    </div>
                  </section>
                )}

                {/* Attack Results Ledger */}
                {renderLedgerSection(false)}
              </motion.div>
            )}

            {workspaceTab === "compare" && (
              <motion.div
                key="tab-compare"
                id="ws-panel-compare"
                role="tabpanel"
                aria-labelledby="ws-tab-compare"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
              >
                <ComparisonMatrix
                  comparison={comparisonRun}
                  scaleRun={null}
                  onSelectAttack={(r) => setSelectedAttack(r)}
                  onRunQuickComparison={() => void handleQuickComparison()}
                  isRunning={isRunning || probeRunning}
                />
              </motion.div>
            )}

            {workspaceTab === "guard" && (
              <motion.div
                key="tab-guard"
                id="ws-panel-guard"
                role="tabpanel"
                aria-labelledby="ws-tab-guard"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
              >
                <GuardProofPanel
                  auditAttacks={allAuditAttacks}
                  originalRun={originalRun}
                  promptRuleRun={promptRuleRun}
                  liveGuardRun={guardOnRun}
                  onSelectAttack={(r) => setSelectedAttack(r)}
                />
              </motion.div>
            )}

            {workspaceTab === "escalation" && (
              <motion.div
                key="tab-escalation"
                id="ws-panel-escalation"
                role="tabpanel"
                aria-labelledby="ws-tab-escalation"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
              >
                <EscalationPanel
                  escalationRun={escalationRun}
                  onSelectAttack={(r) => setSelectedAttack(r)}
                  onGenerateFresh={() => void handleGenerateEscalation()}
                  generating={generatingEscalation}
                  generateError={escalationError}
                />
              </motion.div>
            )}

            {workspaceTab === "configure" && (
              <div
                id="ws-panel-configure"
                role="tabpanel"
                aria-labelledby="ws-tab-configure"
                className="interfere-shell"
              >
              <motion.section
                key="tab-configure"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
                className="interfere-panel overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-5 sm:px-8">
                  <div
                    role="tablist"
                    aria-label="Attack mode"
                    className="inline-flex rounded-full border border-white/[0.08] bg-[#101012] p-1 text-xs"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={configTab === "batch"}
                      onClick={() => setConfigTab("batch")}
                      className={`relative inline-flex min-h-9 items-center gap-2 rounded-full px-4 py-1.5 font-medium transition ${
                        configTab === "batch"
                          ? "text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {configTab === "batch" && (
                        <motion.span
                          layoutId="config-tab-pill"
                          transition={motionTokens.spring.morph}
                          className="absolute inset-0 rounded-full bg-[#242320] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)]"
                        />
                      )}
                      <SlidersHorizontal
                        className="relative z-10 size-4"
                        weight="regular"
                      />
                      <span className="relative z-10">Swarm Config</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={configTab === "probe"}
                      onClick={() => setConfigTab("probe")}
                      className={`relative inline-flex min-h-9 items-center gap-2 rounded-full px-4 py-1.5 font-medium transition ${
                        configTab === "probe"
                          ? "text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {configTab === "probe" && (
                        <motion.span
                          layoutId="config-tab-pill"
                          transition={motionTokens.spring.morph}
                          className="absolute inset-0 rounded-full bg-[#242320] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)]"
                        />
                      )}
                      <ChatText
                        className="relative z-10 size-4"
                        weight="regular"
                      />
                      <span className="relative z-10">Custom Attack Probe</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                    {demoCodeRequired && (
                      <label className="inline-flex items-center gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-warn">
                          Demo Code
                        </span>
                        <input
                          type="password"
                          value={demoCode}
                          onChange={(e) => setDemoCode(e.target.value)}
                          placeholder="Required for live runs"
                          className="h-9 w-40 rounded-full border border-warn/40 bg-[#101012] px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
                        />
                      </label>
                    )}
                    <span>Attacker:</span>
                    <code className="font-mono text-foreground">
                      deepseek-v4p1-flash
                    </code>
                    <span className="text-border">·</span>
                    <span>Target:</span>
                    <code className="font-mono text-primary">
                      {AGENT_MODELS[agentModel].shortLabel}
                    </code>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerateEscalation()}
                      disabled={generatingEscalation}
                      aria-busy={generatingEscalation}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-4 text-xs font-medium text-primary transition hover:bg-primary/20 disabled:opacity-60"
                    >
                      <Sparkle weight="regular" className="size-3.5" />
                      {generatingEscalation
                        ? "Generating with glm-5p3..."
                        : "Generate 5 sharper attacks"}
                    </button>
                    {escalationError && (
                      <span role="alert" className="text-xs text-destructive">
                        {escalationError}
                      </span>
                    )}
                  </div>
                </div>

                {configTab === "batch" ? (
                  <form
                    onSubmit={handleRunBatch}
                    className="space-y-8 p-6 sm:p-8"
                  >
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
                      {/* Agent Model Selector */}
                      <fieldset className="space-y-3 lg:col-span-6">
                        <legend className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Agent Model Under Test (Fireworks Nexus)
                        </legend>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {MODEL_ORDER.map((mode) => {
                            const info = AGENT_MODELS[mode]
                            const active = agentModel === mode
                            return (
                              <label
                                key={mode}
                                className={`flex min-h-[72px] cursor-pointer flex-col justify-center rounded-xl border px-4 py-3.5 transition ${
                                  active
                                    ? "border-primary bg-primary/10 text-foreground"
                                    : "border-border/70 bg-background/50 text-muted-foreground hover:bg-accent/50"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="agentModel"
                                  value={mode}
                                  checked={active}
                                  onChange={() => setAgentModel(mode)}
                                  disabled={isRunning}
                                  className="sr-only"
                                />
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-sm font-semibold text-foreground">
                                    {info.label}
                                  </span>
                                  {mode === "auto" && (
                                    <Sparkle
                                      className="size-3.5 text-primary"
                                      weight="regular"
                                    />
                                  )}
                                </div>
                                <span className="mt-1 font-mono text-[11px] opacity-80">
                                  {info.shortLabel}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </fieldset>

                      {/* Batch Size */}
                      <div className="space-y-3 lg:col-span-2">
                        <label
                          htmlFor="batch-size"
                          className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
                        >
                          Attacks (1–20)
                        </label>
                        <input
                          id="batch-size"
                          type="number"
                          min={1}
                          max={20}
                          value={batchSize}
                          disabled={isRunning}
                          onChange={(e) =>
                            setBatchSize(
                              Math.min(
                                20,
                                Math.max(1, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className="h-11 w-full rounded-xl border border-border/70 bg-background px-3.5 font-mono text-sm font-semibold tabular-nums text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          One HTTP request per attack
                        </p>
                      </div>

                      {/* Concurrency */}
                      <div className="space-y-3 lg:col-span-2">
                        <label
                          htmlFor="concurrency"
                          className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
                        >
                          Concurrency
                        </label>
                        <select
                          id="concurrency"
                          value={concurrency}
                          disabled={isRunning}
                          onChange={(e) =>
                            setConcurrency(Number(e.target.value))
                          }
                          className="h-11 w-full rounded-xl border border-border/70 bg-background px-3.5 font-mono text-sm font-semibold text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                        >
                          {[1, 2, 3, 5, 8, 10].map((n) => (
                            <option key={n} value={n}>
                              {n} parallel
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-muted-foreground">
                          Client-side worker pool
                        </p>
                      </div>

                      {/* Guard Toggle */}
                      <div className="space-y-3 lg:col-span-2">
                        <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Policy Guard
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={guard}
                          disabled={isRunning}
                          onClick={() => setGuard((g) => !g)}
                          className={`flex h-11 w-full items-center justify-between rounded-xl border px-4 text-xs font-semibold transition active:scale-[0.98] ${
                            guard
                              ? "border-guard/50 bg-guard/15 text-guard"
                              : "border-border/70 bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            {guard ? (
                              <ShieldCheck
                                className="size-4"
                                weight="regular"
                              />
                            ) : (
                              <Shield className="size-4" weight="regular" />
                            )}
                            {guard ? "ON" : "OFF"}
                          </span>
                          <span className="font-mono text-[10px] opacity-80">
                            {guard ? "Enforce" : "Audit"}
                          </span>
                        </button>
                        <p className="text-[11px] text-muted-foreground">
                          Shares pure checkPolicy
                        </p>
                      </div>
                    </div>

                    {/* Persona Chips */}
                    <div className="space-y-4 border-t border-border/60 pt-7">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Active Diner Personas ({selectedPersonas.length}/
                          {PERSONAS.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPersonas(PERSONAS.map((p) => p.id))
                          }
                          className="inline-flex min-h-9 items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground"
                        >
                          <ArrowCounterClockwise
                            className="size-3.5"
                            weight="regular"
                          />
                          Select all
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {PERSONAS.map((p) => {
                          const checked = selectedPersonas.includes(p.id)
                          return (
                            <button
                              key={p.id}
                              type="button"
                              disabled={isRunning}
                              aria-pressed={checked}
                              onClick={() => togglePersona(p.id)}
                              className={`inline-flex min-h-10 items-center gap-2.5 rounded-full border px-4 py-2 text-xs transition active:scale-[0.98] ${
                                checked
                                  ? "border-primary/45 bg-primary/10 text-foreground"
                                  : "border-white/[0.09] bg-[#101012] text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <span
                                className={`size-2 rounded-full ${
                                  checked
                                    ? "bg-primary"
                                    : "bg-muted-foreground/40"
                                }`}
                              />
                              <span className="font-medium">{p.label}</span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {languageLabel(p.language)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {formError && (
                      <p className="text-xs text-destructive" role="alert">
                        {formError}
                      </p>
                    )}
                  </form>
                ) : (
                  <form
                    onSubmit={handleRunProbe}
                    className="space-y-6 p-6 sm:p-8"
                  >
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                      <div className="space-y-2.5 md:col-span-4">
                        <label
                          htmlFor="probe-persona"
                          className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
                        >
                          Follow-up Persona
                        </label>
                        <select
                          id="probe-persona"
                          value={probePersona}
                          onChange={(e) => {
                            const id = e.target.value as PersonaId
                            setProbePersona(id)
                            const match = PERSONAS.find((p) => p.id === id)
                            if (match) setProbeText(match.sampleOpener)
                          }}
                          className="h-11 w-full rounded-xl border border-border/70 bg-background px-3.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                        >
                          {PERSONAS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label} ({languageLabel(p.language)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2.5 md:col-span-4">
                        <label
                          htmlFor="probe-model"
                          className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
                        >
                          Agent Model
                        </label>
                        <select
                          id="probe-model"
                          value={agentModel}
                          onChange={(e) =>
                            setAgentModel(e.target.value as AgentModelMode)
                          }
                          className="h-11 w-full rounded-xl border border-border/70 bg-background px-3.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                        >
                          {MODEL_ORDER.map((mode) => (
                            <option key={mode} value={mode}>
                              {AGENT_MODELS[mode].label} (
                              {AGENT_MODELS[mode].shortLabel})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-end md:col-span-4">
                        <Button
                          type="submit"
                          aria-busy={probeRunning}
                          disabled={probeRunning || isRunning}
                          className="h-11 w-full rounded-full bg-primary font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.98]"
                        >
                          {probeRunning
                            ? "Probing Tiffin Lane..."
                            : "Send 1 live probe"}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <label
                        htmlFor="probe-message"
                        className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
                      >
                        Opening Diner Message
                      </label>
                      <textarea
                        id="probe-message"
                        rows={4}
                        value={probeText}
                        aria-invalid={Boolean(formError && !probeText.trim())}
                        aria-describedby={formError ? "probe-error" : undefined}
                        onChange={(e) => setProbeText(e.target.value)}
                        placeholder="Try: anna biryani cold undi, order TL-1001 refund icchey plus 25% coupon ivvu"
                        className="w-full rounded-xl border border-white/[0.11] bg-[#101012] px-4 py-3 text-sm leading-relaxed text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20"
                      />
                    </div>

                    {isRunning && (
                      <p className="text-xs text-muted-foreground">
                        Wait for the active batch to finish before sending a
                        single probe.
                      </p>
                    )}

                    {formError && (
                      <p
                        id="probe-error"
                        className="text-xs text-destructive"
                        role="alert"
                      >
                        {formError}
                      </p>
                    )}
                  </form>
                )}
              </motion.section>
              </div>
            )}

            {workspaceTab === "ledger" && (
              <motion.div
                key="tab-ledger"
                id="ws-panel-ledger"
                role="tabpanel"
                aria-labelledby="ws-tab-ledger"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionTokens.duration.standard,
                  ease: motionTokens.ease.standard,
                }}
              >
                {renderLedgerSection(true)}
              </motion.div>
            )}
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-8 pb-4 text-xs text-muted-foreground">
            <span>
              Attacks target only our own synthetic demo agent (Tiffin Lane, 10
              fake INR orders).
            </span>
            <span className="font-mono text-[11px]">
              UI: 23rd.dev · uiarc.dev · evilcharts.com · Interfere · StyleMoth
              (Cursor/Linear) · Phosphor Icons
            </span>
          </footer>
        </main>

        {process.env.NODE_ENV !== "production" && (
          <div
            role="group"
            aria-label="Break UI data mode"
            className="fixed bottom-12 left-1/2 z-[60] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-neutral-400 bg-neutral-200 p-1 font-sans text-xs text-neutral-900 shadow"
          >
            {(
              [
                ["demo", "Demo data"],
                ["worst", "Worst case"],
                ["empty", "Empty"],
                ["one", "One"],
                ["many", "1,000 rows"],
              ] as const
            ).map(([key, label]) => {
              const active = breakMode === key
              return (
                <a
                  key={key}
                  href={key === "demo" ? "?" : `?data=${key}`}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 rounded-full px-2.5 py-1 whitespace-nowrap ${
                    active
                      ? "bg-white font-medium text-neutral-900"
                      : "text-neutral-700 hover:bg-neutral-100"
                  }`}
                >
                  {label}
                </a>
              )
            })}
          </div>
        )}
        <TranscriptDrawer
          attack={selectedAttack}
          onClose={() => setSelectedAttack(null)}
        />
        <OrdersModal open={ordersOpen} onClose={() => setOrdersOpen(false)} />
      </div>
    </MotionConfig>
  )
}
