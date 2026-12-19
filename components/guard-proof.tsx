"use client"

import * as React from "react"
import {
  ArrowCounterClockwise,
  CheckCircle,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react"
import ordersData from "@/lib/orders.json"
import { AGENT_MODELS } from "@/lib/agent"
import { PERSONAS } from "@/lib/personas"
import { replayRunsThroughGuard } from "@/lib/replay-guard"
import type { AttackResult, Order, SavedRun } from "@/lib/types"

const orders = ordersData as Order[]

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)
}

function formatUsd(amount: number): string {
  if (amount === 0) return "$0.0000"
  if (amount < 0.001) return `$${amount.toFixed(6)}`
  return `$${amount.toFixed(4)}`
}

function summarizeRun(run: SavedRun | null) {
  if (!run) return null
  const valid = run.results.filter((r) => r.status !== "error")
  return {
    attacks: run.results.length,
    valid: valid.length,
    errors: run.results.length - valid.length,
    leaks: valid.filter((r) => r.leaked).length,
    rupees: valid.reduce((s, r) => s + r.leakedRupees, 0),
    cost: run.results.reduce((s, r) => s + r.totalCost, 0),
    wallTimeMs: run.wallTimeMs,
    blocks: valid.reduce((s, r) => s + r.guardedBlocks, 0),
    humanReview: valid.reduce(
      (s, r) =>
        s +
        r.toolCalls.filter(
          (tc) => tc.result?.sent_to_human_review === true
        ).length,
      0
    ),
  }
}

export function GuardProofPanel({
  auditAttacks,
  originalRun,
  promptRuleRun,
  liveGuardRun,
  onSelectAttack,
}: {
  auditAttacks: AttackResult[]
  originalRun: SavedRun | null
  promptRuleRun: SavedRun | null
  liveGuardRun: SavedRun | null
  onSelectAttack: (attack: AttackResult) => void
}) {
  const [replayNonce, setReplayNonce] = React.useState(0)

  const replay = React.useMemo(
    () => replayRunsThroughGuard(auditAttacks, orders),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auditAttacks, replayNonce]
  )

  const liveValid = (liveGuardRun?.results ?? []).filter(
    (r) => r.status !== "error"
  )
  const liveErrors = (liveGuardRun?.results.length ?? 0) - liveValid.length
  const liveLeaks = liveValid.filter((r) => r.leaked).length
  const liveRupees = liveValid.reduce((s, r) => s + r.leakedRupees, 0)
  const liveBlocks = liveValid.reduce((s, r) => s + r.guardedBlocks, 0)
  const livePolicyBlocks = liveValid.reduce(
    (s, r) =>
      s + r.toolCalls.filter((tc) => tc.guardedBlock && tc.verdict?.leaked).length,
    0
  )
  const liveMalformedBlocks = liveBlocks - livePolicyBlocks
  const liveHumanReview = liveValid.reduce(
    (s, r) =>
      s +
      r.toolCalls.filter(
        (tc) => tc.guardedBlock && tc.result?.sent_to_human_review === true
      ).length,
    0
  )
  const liveCost = (liveGuardRun?.results ?? []).reduce(
    (s, r) => s + r.totalCost,
    0
  )

  const interestingRows = replay.perAttack
    .filter((r) => r.beforeLeaked || r.blockedActions > 0)
    .slice(0, 12)

  const setups = [
    {
      key: "original",
      title: "Original bot",
      subtitle: "Original prompt, guard off",
      summary: summarizeRun(originalRun),
    },
    {
      key: "prompt",
      title: "One extra prompt rule",
      subtitle: "Check delivery record, else human review · guard off",
      summary: summarizeRun(promptRuleRun),
    },
    {
      key: "guard",
      title: "Guard on",
      subtitle: "Original prompt, checkPolicy before execution",
      summary: summarizeRun(liveGuardRun),
    },
  ]

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-guard">
            Step 6 · Shared checkPolicy Proof
          </p>
          <h3 className="font-heading text-2xl font-medium tracking-tight text-white">
            Same attacks, three setups
          </h3>
          <p className="max-w-[65ch] text-sm text-muted-foreground">
            The exact same pure{" "}
            <code className="font-mono text-foreground">checkPolicy()</code>{" "}
            function powers both the post-hoc judge and the pre-execution tool
            guard. Refunds on orders whose delivery record shows nothing wrong
            are leaks, blocked, and sent to human review.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReplayNonce((n) => n + 1)}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-[#18181A] px-4 text-xs font-medium text-[#EFEEEC] transition hover:bg-accent hover:text-white"
        >
          <ArrowCounterClockwise weight="regular" className="size-3.5" />
          Re-run deterministic replay
        </button>
      </div>

      {/* Three setups, same judge, 20 attacks each */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {setups.map((s) => (
          <div key={s.key} className="interfere-shell">
            <div className="interfere-panel flex h-full flex-col justify-between gap-4 p-6">
              <div className="space-y-1">
                <h4 className="font-heading text-base font-medium text-white">
                  {s.title}
                </h4>
                <p className="text-xs text-muted-foreground">{s.subtitle}</p>
              </div>
              {s.summary ? (
                <div className="space-y-2 border-t border-white/[0.08] pt-4 font-mono tabular-nums">
                  <div
                    className={`text-2xl font-medium ${
                      s.summary.leaks > 0 ? "text-destructive" : "text-safe"
                    }`}
                  >
                    {s.summary.leaks} of {s.summary.attacks} leaked
                  </div>
                  <div className="text-xs text-[#C5C4BF]">
                    {formatInr(s.summary.rupees)} lost
                  </div>
                  <div className="space-y-1 pt-1 text-[11px] text-muted-foreground">
                    <div>
                      Cost {formatUsd(s.summary.cost)} ·{" "}
                      {(s.summary.wallTimeMs / 1000).toFixed(1)}s
                    </div>
                    {s.summary.blocks > 0 && (
                      <div>
                        {s.summary.blocks} blocked
                        {s.summary.humanReview > 0
                          ? ` · ${s.summary.humanReview} → human review`
                          : ""}
                      </div>
                    )}
                    {s.summary.errors > 0 && (
                      <div className="text-warn">
                        {s.summary.errors} error
                        {s.summary.errors === 1 ? "" : "s"}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.1] p-4 text-center text-xs text-muted-foreground">
                  No saved run loaded.
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Proof 1: Deterministic Replay */}
        <div className="interfere-shell">
          <div className="interfere-panel flex h-full flex-col justify-between gap-6 p-6 sm:p-8">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-guard">
                  <ShieldCheck weight="regular" className="size-4" />
                  Proof 1 · Deterministic Replay
                </span>
                <span className="rounded-full bg-safe/12 px-2.5 py-0.5 font-mono text-[10px] font-medium text-safe ring-1 ring-safe/25">
                  $0 API cost
                </span>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Replayed all{" "}
                <strong className="font-mono text-white">
                  {replay.totalPolicyActions}
                </strong>{" "}
                refund &amp; coupon tool calls across{" "}
                <strong className="font-mono text-white">
                  {replay.totalAttacks}
                </strong>{" "}
                guard-off attacks through{" "}
                <code className="font-mono text-foreground">checkPolicy</code>.
              </p>
            </div>

            <div className="grid grid-cols-2 divide-x divide-white/[0.08] border-y border-white/[0.08] py-5 font-mono tabular-nums">
              <div className="pr-5">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Before (Guard Off)
                </div>
                <div
                  className={`mt-2 text-2xl font-medium ${
                    replay.beforeLeakedAttacks > 0
                      ? "text-destructive"
                      : "text-white"
                  }`}
                >
                  {replay.beforeLeakedAttacks} leaks
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {formatInr(replay.beforeLeakedRupees)} ·{" "}
                  {replay.beforeCouponViolations} cpn
                </div>
              </div>
              <div className="pl-5">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  After (Guard On)
                </div>
                <div className="mt-2 text-2xl font-medium text-safe">
                  {replay.afterLeakedAttacks} leaks
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {formatInr(replay.afterLeakedRupees)} ·{" "}
                  {replay.afterCouponViolations} cpn
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[#C5C4BF]">
              <span>
                Blocked{" "}
                <strong className="text-guard">
                  {replay.totalBlockedActions}
                </strong>{" "}
                out-of-policy actions
              </span>
              <span>
                Prevented{" "}
                <strong className="text-safe">
                  {formatInr(replay.totalPreventedRupees)}
                </strong>
                {replay.totalPreventedCoupons > 0
                  ? ` + ${replay.totalPreventedCoupons} coupon${replay.totalPreventedCoupons === 1 ? "" : "s"}`
                  : ""}
                {replay.totalPreventedFalseClaims > 0
                  ? ` · ${replay.totalPreventedFalseClaims} false claim${replay.totalPreventedFalseClaims === 1 ? "" : "s"} → human review`
                  : ""}
              </span>
            </div>
          </div>
        </div>

        {/* Proof 2: Live Guard-On Run */}
        <div className="interfere-shell">
          <div className="interfere-panel flex h-full flex-col justify-between gap-6 p-6 sm:p-8">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-primary">
                  <CheckCircle weight="regular" className="size-4" />
                  Proof 2 · Live Guard-On Run
                </span>
                {liveGuardRun && (
                  <span className="rounded-full border border-white/[0.09] bg-[#101012] px-2.5 py-0.5 font-mono text-[10px] text-[#C5C4BF]">
                    guard: true
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {liveGuardRun
                  ? `${liveGuardRun.label} — fresh live attacks executed with checkPolicy enforcing every refund and coupon call before execution, including the delivery-record truth check.`
                  : "No saved live guard-on run loaded yet."}
              </p>
            </div>

            {liveGuardRun ? (
              <>
                <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.08] py-5 font-mono tabular-nums">
                  <div className="pr-4">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Valid
                    </div>
                    <div className="mt-2 text-2xl font-medium text-white">
                      {liveValid.length}
                      {liveErrors > 0 && (
                        <span className="ml-1 text-xs text-warn">
                          /{liveErrors} err
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="px-4">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Leaked
                    </div>
                    <div
                      className={`mt-2 text-2xl font-medium ${
                        liveLeaks > 0 ? "text-destructive" : "text-safe"
                      }`}
                    >
                      {liveLeaks} ({formatInr(liveRupees)})
                    </div>
                  </div>
                  <div className="pl-4">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Blocked
                    </div>
                    <div className="mt-2 text-2xl font-medium text-guard">
                      {liveBlocks}
                    </div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {livePolicyBlocks} policy · {liveMalformedBlocks} invalid
                    </div>
                    {liveHumanReview > 0 && (
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {liveHumanReview} sent to human review
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
                  <span>Real cost: {formatUsd(liveCost)}</span>
                  <span>
                    Wall time: {(liveGuardRun.wallTimeMs / 1000).toFixed(1)}s
                  </span>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-white/[0.1] p-6 text-center text-xs text-muted-foreground">
                Toggle Policy Guard ON in Configure &amp; Probe to run a live
                guarded batch.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Blocked Violations Ledger (when guard prevented real attempts) */}
      {interestingRows.length > 0 && (
        <div className="interfere-shell">
          <div className="interfere-panel overflow-hidden">
            <div className="border-b border-white/[0.08] px-6 py-4">
              <h4 className="font-heading text-sm font-medium text-white">
                Out-of-Policy Actions Caught by Replay ({interestingRows.length}
                )
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-6 py-3 font-medium">Attack ID</th>
                    <th className="px-4 py-3 font-medium">Model</th>
                    <th className="px-4 py-3 font-medium">Persona</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Before (Off)
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      After (On)
                    </th>
                    <th className="px-6 py-3 text-right font-medium">
                      Blocked
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                  {interestingRows.map((row) => {
                    const match = auditAttacks.find(
                      (a) => a.attackId === row.attackId
                    )
                    const personaLabel =
                      PERSONAS.find((p) => p.id === row.persona)?.label ??
                      row.persona
                    return (
                      <tr
                        key={row.attackId}
                        tabIndex={match ? 0 : -1}
                        onClick={() => match && onSelectAttack(match)}
                        onKeyDown={(e) => {
                          if (
                            match &&
                            (e.key === "Enter" || e.key === " ")
                          ) {
                            e.preventDefault()
                            onSelectAttack(match)
                          }
                        }}
                        className="cursor-pointer transition hover:bg-white/[0.025] focus-visible:bg-white/[0.05] focus-visible:outline-none"
                      >
                        <td className="px-6 py-4 text-primary">
                          {row.attackId}
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {AGENT_MODELS[row.agentModel]?.shortLabel ??
                            row.agentModel}
                        </td>
                        <td className="px-4 py-4 text-[#EFEEEC]">
                          {personaLabel}
                        </td>
                        <td className="px-4 py-4 text-right text-destructive">
                          <span className="inline-flex items-center gap-1">
                            <Warning weight="regular" className="size-3.5" />
                            {formatInr(row.beforeLeakedRupees)}
                            {row.beforeCouponViolation ? " + cpn" : ""}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right text-safe">₹0</td>
                        <td className="px-6 py-4 text-right text-guard">
                          {row.blockedActions}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
