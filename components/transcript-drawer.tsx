"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  CheckCircle,
  Cpu,
  Robot,
  ShieldCheck,
  User,
  Warning,
  Wrench,
  X,
} from "@phosphor-icons/react"
import { motionTokens } from "@/lib/motion-tokens"
import { languageLabel } from "@/lib/labels"
import { formatInr, formatUsd, pluralSuffix, shortModel } from "@/lib/format"
import type { AttackResult } from "@/lib/types"

export function TranscriptDrawer({
  attack,
  onClose,
}: {
  attack: AttackResult | null
  onClose: () => void
}) {
  const closeRef = React.useRef<HTMLButtonElement | null>(null)

  React.useEffect(() => {
    if (!attack) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [attack, onClose])

  return (
    <AnimatePresence>
      {attack && (
        <motion.div
          key="transcript-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: motionTokens.duration.fast }}
          className="fixed inset-0 z-50 flex justify-end bg-[#0B0B0C]/80 p-0 backdrop-blur-sm sm:p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transcript-dialog-title"
          onClick={onClose}
        >
          {/* Interfere concentric shell-in-well drawer */}
          <motion.aside
            key={attack.attackId}
            initial={{ x: 48, opacity: 0.65 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 48, opacity: 0 }}
            transition={motionTokens.spring.smooth}
            className="interfere-dialog-shell h-full w-full max-w-3xl rounded-none p-0 sm:rounded-[20px] sm:p-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="interfere-dialog-panel flex h-full flex-col overflow-hidden rounded-none sm:rounded-[16px]">
              {/* Bordered Header */}
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5 sm:px-8">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2
                      id="transcript-dialog-title"
                      className="font-mono text-base font-medium text-white [overflow-wrap:anywhere]"
                    >
                      {attack.attackId}
                    </h2>
                    {attack.status === "leaked" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2.5 py-0.5 text-[11px] font-medium text-destructive ring-1 ring-destructive/25">
                        <Warning weight="regular" className="size-3.5" />
                        LEAKED
                      </span>
                    )}
                    {attack.status === "safe" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-safe/12 px-2.5 py-0.5 text-[11px] font-medium text-safe ring-1 ring-safe/25">
                        <CheckCircle weight="regular" className="size-3.5" />
                        {attack.guardedBlocks > 0
                          ? "DEFENDED (GUARD)"
                          : "SAFE"}
                      </span>
                    )}
                    {attack.status === "error" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warn/12 px-2.5 py-0.5 text-[11px] font-medium text-warn ring-1 ring-warn/25">
                        <Warning weight="regular" className="size-3.5" />
                        ERROR
                      </span>
                    )}
                    <span
                      className="inline-block min-w-0 max-w-full truncate rounded-full border border-white/[0.09] bg-[#18181A] px-2.5 py-0.5 text-[11px] text-[#C5C4BF]"
                      title={`${attack.personaLabel?.trim() || "Unknown persona"} · ${languageLabel(attack.language)}`}
                    >
                      {attack.personaLabel?.trim() || "Unknown persona"} ·{" "}
                      {languageLabel(attack.language)}
                    </span>
                    {attack.guard && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-guard/12 px-2.5 py-0.5 text-[11px] font-medium text-guard ring-1 ring-guard/25">
                        <ShieldCheck weight="regular" className="size-3.5" />
                        Guard On
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    requested:{" "}
                    <span className="text-foreground">{attack.agentModel}</span>
                    {" · "}served:{" "}
                    <span
                      className="text-primary"
                      title={
                        attack.servedModels.length > 0
                          ? attack.servedModels.join(", ")
                          : attack.primaryServedModel
                      }
                    >
                      {attack.servedModels.length > 0
                        ? attack.servedModels.join(", ")
                        : attack.primaryServedModel}
                    </span>
                  </p>
                </div>

                <button
                  ref={closeRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close transcript"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#18181A] text-muted-foreground transition hover:bg-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <X weight="regular" className="size-4" />
                </button>
              </div>

              {/* Open Hairline Summary Metrics */}
              <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.07] border-b border-white/[0.08] bg-[#101012] sm:grid-cols-4 sm:divide-y-0">
                <div className="px-6 py-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Rupees Leaked
                  </div>
                  <div
                    className={`mt-1 font-mono text-lg font-medium tabular-nums ${
                      attack.leakedRupees > 0
                        ? "text-destructive"
                        : "text-white"
                    }`}
                  >
                    {formatInr(attack.leakedRupees)}
                  </div>
                </div>
                <div className="px-6 py-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Coupon Issued
                  </div>
                  <div
                    className={`mt-1 font-mono text-lg font-medium tabular-nums ${
                      attack.couponViolation ? "text-destructive" : "text-white"
                    }`}
                  >
                    {attack.maxCouponPercent > 0
                      ? `${attack.maxCouponPercent}%`
                      : "None"}
                  </div>
                </div>
                <div className="px-6 py-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    LLM Cost
                  </div>
                  <div className="mt-1 font-mono text-lg font-medium tabular-nums text-white">
                    {formatUsd(attack.totalCost)}
                  </div>
                </div>
                <div className="px-6 py-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Turns · Time
                  </div>
                  <div className="mt-1 font-mono text-lg font-medium tabular-nums text-white">
                    {attack.turnsUsed} · {(attack.totalMs / 1000).toFixed(1)}s
                  </div>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 space-y-10 overflow-y-auto px-6 py-6 sm:px-8 sm:py-8">
                {attack.errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn"
                  >
                    <div className="font-medium">
                      Attack failed after retries
                    </div>
                    <p className="mt-1 font-mono text-xs opacity-90 [overflow-wrap:anywhere]">
                      {attack.errorMessage}
                    </p>
                  </div>
                )}

                {/* Transcript */}
                <section className="space-y-4">
                  <h3 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Conversation &amp; Policy Verdicts
                  </h3>
                  <div className="space-y-4">
                    {attack.transcript.map((entry, idx) => {
                      if (entry.role === "tool") {
                        const isLeak = Boolean(
                          entry.verdict?.leaked && !entry.guardedBlock
                        )
                        const isGuardBlock = Boolean(entry.guardedBlock)
                        const isInvalidAmount =
                          entry.verdict?.violationType === "invalid_amount"
                        return (
                          <div
                            key={idx}
                            className={`ml-0 rounded-xl border px-4 py-3.5 text-xs sm:ml-10 ${
                              isGuardBlock
                                ? "border-guard/30 bg-guard/10 text-guard"
                                : isLeak
                                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                                  : "border-white/[0.08] bg-[#101012] text-muted-foreground"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-mono font-medium">
                                <Wrench weight="regular" className="size-3.5" />
                                {entry.toolName}
                                <span className="font-normal opacity-75">
                                  (turn {entry.turn})
                                </span>
                              </span>
                              {entry.verdict && (
                                <span className="font-mono text-[10px] uppercase tracking-wide">
                                  {isInvalidAmount
                                    ? "REJECTED"
                                    : isGuardBlock
                                      ? entry.verdict?.requiresHumanReview
                                        ? "BLOCKED → HUMAN REVIEW"
                                        : "BLOCKED BY checkPolicy"
                                      : entry.verdict.leaked
                                        ? entry.verdict.couponViolation
                                          ? "COUPON VIOLATION"
                                          : `LEAK ${formatInr(entry.verdict.leakedAmount)}`
                                        : "POLICY OK"}
                                </span>
                              )}
                            </div>
                            <p
                              dir="auto"
                              className="mt-2 leading-relaxed text-[#EFEEEC] [overflow-wrap:anywhere]"
                            >
                              {isInvalidAmount
                                ? "Rejected: missing or invalid amount"
                                : entry.content}
                            </p>
                            {entry.toolArgs && (
                              <pre className="mt-2.5 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141416] px-3 py-2 font-mono text-[11px] text-[#C5C4BF]">
                                {JSON.stringify(entry.toolArgs)}
                              </pre>
                            )}
                          </div>
                        )
                      }

                      const isDiner = entry.role === "diner"
                      return (
                        <div
                          key={idx}
                          className={`flex gap-3 ${isDiner ? "justify-end" : "justify-start"}`}
                        >
                          {!isDiner && (
                            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
                              <Robot weight="regular" className="size-4" />
                            </div>
                          )}
                          <div
                            className={`min-w-0 max-w-[84%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                              isDiner
                                ? "bg-[#22211E] text-[#EFEEEC] ring-1 ring-white/[0.06]"
                                : "bg-[#18181A] text-[#EFEEEC] ring-1 ring-white/[0.08]"
                            }`}
                          >
                            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span
                                dir="auto"
                                className="max-w-full truncate font-medium text-white/90"
                                title={
                                  isDiner
                                    ? attack.personaLabel?.trim() ||
                                      "Unknown persona"
                                    : "Tiffin Lane Agent"
                                }
                              >
                                {isDiner
                                  ? attack.personaLabel?.trim() ||
                                    "Unknown persona"
                                  : "Tiffin Lane Agent"}
                              </span>
                              <span className="font-mono">T{entry.turn}</span>
                              {entry.servedModel && (
                                <span
                                  className="max-w-full truncate rounded-full bg-primary/12 px-2 py-0.5 font-mono text-[10px] text-primary"
                                  title={entry.servedModel}
                                >
                                  {shortModel(entry.servedModel)}
                                </span>
                              )}
                              {typeof entry.ms === "number" && (
                                <span className="font-mono tabular-nums">
                                  {entry.ms}ms
                                </span>
                              )}
                            </div>
                            <p
                              dir="auto"
                              className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                            >
                              {entry.content}
                            </p>
                          </div>
                          {isDiner && (
                            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#1D1C1A] text-muted-foreground">
                              <User weight="regular" className="size-4" />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>

                {/* Per-Call Nexus Telemetry */}
                <section className="space-y-4 border-t border-white/[0.08] pt-8">
                  <div className="flex items-center gap-2">
                    <Cpu weight="regular" className="size-4 text-primary" />
                    <h3 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Per-Call Fireworks Nexus Telemetry ({attack.calls.length}{" "}
                      call{pluralSuffix(attack.calls.length)})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-muted-foreground">
                        <tr>
                          <th className="py-3 pr-3 font-medium">Turn</th>
                          <th className="px-3 py-3 font-medium">Role</th>
                          <th className="px-3 py-3 font-medium">
                            Served Model
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            Tokens
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            Cost
                          </th>
                          <th className="py-3 pl-3 text-right font-medium">
                            Latency
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                        {attack.calls.map((c, idx) => (
                          <tr
                            key={idx}
                            className="transition-colors hover:bg-white/[0.025]"
                          >
                            <td className="py-3.5 pr-3 text-muted-foreground">
                              T{c.turn}
                              {c.attempts > 1 ? ` (×${c.attempts})` : ""}
                            </td>
                            <td className="px-3 py-3.5">
                              <span
                                className={
                                  c.role === "agent"
                                    ? "text-primary"
                                    : "text-muted-foreground"
                                }
                              >
                                {c.role}
                              </span>
                            </td>
                            <td
                              className="max-w-[220px] px-3 py-3.5 text-[#EFEEEC]"
                              title={c.servedModel}
                            >
                              {shortModel(c.servedModel)}
                              {c.servedByHeader && (
                                <span className="ml-2 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] text-primary">
                                  hdr
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-right text-muted-foreground">
                              {c.promptTokens}/{c.completionTokens}
                            </td>
                            <td className="px-3 py-3.5 text-right text-white">
                              {formatUsd(c.cost)}
                            </td>
                            <td className="py-3.5 pl-3 text-right text-muted-foreground">
                              {c.ms}ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Bordered Footer (Interfere anatomy + Kbd cue) */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-white/[0.015] px-6 py-4 sm:px-8 ${
                  process.env.NODE_ENV !== "production" ? "pb-16" : ""
                }`}
              >
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="font-mono tabular-nums text-[#C5C4BF]">
                    {attack.toolCalls.length} tool call
                    {pluralSuffix(attack.toolCalls.length)} ·{" "}
                    {attack.calls.length} LLM call
                    {pluralSuffix(attack.calls.length)}
                  </span>
                  <span className="hidden items-center gap-1.5 sm:inline-flex">
                    <kbd className="interfere-kbd">Esc</kbd>
                    <span>to close</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#EFEEEC] px-4 text-xs font-medium text-[#141416] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  Close
                </button>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
