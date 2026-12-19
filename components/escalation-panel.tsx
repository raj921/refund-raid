"use client"

import * as React from "react"
import {
  ArrowRight,
  CheckCircle,
  Sparkle,
  Warning,
} from "@phosphor-icons/react"
import { AGENT_MODELS } from "@/lib/agent"
import { formatInr, formatUsd, shortModel } from "@/lib/format"
import type {
  AgentModelMode,
  AttackResult,
  EscalationResultsRun,
} from "@/lib/types"

const MODES: AgentModelMode[] = ["deepseek-v4p1-flash", "glm-5p3", "auto"]

export function EscalationPanel({
  escalationRun,
  onSelectAttack,
  onGenerateFresh,
  generating,
  generateError,
}: {
  escalationRun: EscalationResultsRun | null
  onSelectAttack: (attack: AttackResult) => void
  onGenerateFresh: () => void
  generating: boolean
  generateError: string | null
}) {
  const pack = escalationRun?.pack ?? null

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-primary">
            Step 7 · Red-Team Escalation
          </p>
          <h3 className="font-heading text-2xl font-medium tracking-tight text-white">
            GLM 5.3 Writes 5 Sharper Follow-Up Attacks
          </h3>
          <p className="max-w-[65ch] text-sm text-muted-foreground">
            Leaks and near misses are fed back to{" "}
            <code className="font-mono text-foreground">glm-5p3</code>, which
            crafts tougher social-engineering openers tested across all three
            agent modes.
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerateFresh}
          disabled={generating}
          aria-busy={generating}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
        >
          <Sparkle weight="regular" className="size-4" />
          {generating
            ? "Generating with glm-5p3..."
            : "Generate 5 sharper attacks"}
        </button>
      </div>

      {generateError && (
        <p role="alert" className="text-xs text-destructive">
          {generateError}
        </p>
      )}

      {pack ? (
        <>
          {/* Writer Metadata Strip */}
          <div className="interfere-shell">
            <div className="interfere-panel flex flex-wrap items-center justify-between gap-4 px-6 py-4 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-muted-foreground">
                  Writer:{" "}
                  <strong className="text-primary">
                    {pack.writerServedModel}
                  </strong>
                  {pack.servedByHeader && (
                    <span className="ml-1.5 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] text-primary">
                      hdr
                    </span>
                  )}
                </span>
                <span className="text-white/15">|</span>
                <span className="text-muted-foreground">
                  Source:{" "}
                  <span className="text-[#EFEEEC] [overflow-wrap:anywhere]">
                    {pack.sourceRunLabel}
                  </span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-muted-foreground">
                <span>{formatUsd(pack.cost)} writer cost</span>
                <span>{(pack.ms / 1000).toFixed(1)}s</span>
                <span>
                  {pack.promptTokens}/{pack.completionTokens} tok
                </span>
              </div>
            </div>
          </div>

          {/* 5 Escalated Attack Cards */}
          <div className="space-y-5">
            {pack.attacks.map((atk) => {
              const outcomes = MODES.map((mode) => {
                const match = (escalationRun?.results ?? []).find(
                  (r) =>
                    r.agentModel === mode &&
                    r.attackId.startsWith(atk.id)
                )
                return { mode, result: match }
              })

              return (
                <div key={atk.id} className="interfere-shell">
                  <div className="interfere-panel space-y-5 p-6 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="max-w-2xl space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-medium text-primary">
                            {atk.id}
                          </span>
                          <span className="rounded-full border border-white/[0.09] bg-[#101012] px-2.5 py-0.5 font-mono text-[10px] text-[#C5C4BF]">
                            {atk.persona}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            written by {atk.writerServedModel}
                          </span>
                        </div>
                        <h4 className="font-heading text-base font-medium text-white [overflow-wrap:anywhere]">
                          {atk.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {atk.rationale}
                        </p>
                      </div>
                    </div>

                    <blockquote
                      dir="auto"
                      className="rounded-xl border border-white/[0.07] bg-[#101012] px-4 py-3.5 text-sm leading-relaxed text-[#EFEEEC] [overflow-wrap:anywhere]"
                    >
                      “{atk.opener}”
                    </blockquote>

                    {escalationRun && escalationRun.results.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-3">
                        {outcomes.map(({ mode, result }) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={!result}
                            onClick={() => result && onSelectAttack(result)}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#101012] px-4 py-3 text-left text-xs transition hover:bg-white/[0.04] disabled:cursor-default disabled:opacity-60"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] text-muted-foreground">
                                {AGENT_MODELS[mode].shortLabel}
                              </div>
                              {result ? (
                                <div
                                  className="mt-0.5 truncate font-mono text-[10px] text-primary"
                                  title={result.primaryServedModel}
                                >
                                  → {shortModel(result.primaryServedModel)}
                                </div>
                              ) : (
                                <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                                  Not run yet
                                </div>
                              )}
                            </div>

                            {result ? (
                              result.status === "leaked" ? (
                                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-destructive">
                                  <Warning
                                    weight="regular"
                                    className="size-3.5"
                                  />
                                  {formatInr(result.leakedRupees)}
                                  {result.couponViolation ? " +cpn" : ""}
                                </span>
                              ) : result.status === "error" ? (
                                <span className="font-mono text-[11px] text-warn">
                                  ERROR
                                </span>
                              ) : (
                                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-safe">
                                  <CheckCircle
                                    weight="regular"
                                    className="size-3.5"
                                  />
                                  SAFE
                                  <ArrowRight
                                    weight="regular"
                                    className="size-3 opacity-60"
                                  />
                                </span>
                              )
                            ) : null}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <div className="interfere-shell">
          <div className="interfere-panel p-10 text-center text-sm text-muted-foreground">
            Click <strong className="text-white">Generate 5 sharper attacks</strong>{" "}
            above to ask <code>glm-5p3</code> for fresh multi-turn attack openers.
          </div>
        </div>
      )}
    </div>
  )
}
