"use client"

import * as React from "react"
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
    <div className="vbg-stack" data-gap="section">
      <div className="vbg-custom-row">
        <div className="vbg-stack">
          <h2 className="vbg-heading-24">
            Sharper follow-up attacks from GLM 5.3
          </h2>
          <p className="vbg-reading">
            Leaks and near misses are fed back to <code>glm-5p3</code>, which
            writes tougher social-engineering openers. They are not run
            automatically: paste one into Custom attack probe to test it.
          </p>
        </div>

        <button
          type="button"
          data-variant="primary"
          onClick={onGenerateFresh}
          disabled={generating}
          aria-busy={generating}
        >
          {generating
            ? "Generating with glm-5p3..."
            : "Generate 5 sharper attacks"}
        </button>
      </div>

      {generateError && (
        <p role="alert" className="vbg-error">
          {generateError}
        </p>
      )}

      {pack ? (
        <>
          <p className="vbg-meta">
            Writer <span className="vbg-mono">{pack.writerServedModel}</span>
            {pack.servedByHeader ? " (response header)" : ""} · Source{" "}
            {pack.sourceRunLabel} · {formatUsd(pack.cost)} writer cost ·{" "}
            {(pack.ms / 1000).toFixed(1)}s · {pack.promptTokens}/
            {pack.completionTokens} tokens
          </p>

          <div className="vbg-stack" data-gap="group">
            {pack.attacks.map((atk) => {
              const outcomes = MODES.map((mode) => {
                const match = (escalationRun?.results ?? []).find(
                  (r) =>
                    r.agentModel === mode && r.attackId.startsWith(atk.id)
                )
                return { mode, result: match }
              })

              return (
                <article key={atk.id} className="vbg-custom-attack">
                  <div className="vbg-stack" data-gap="tight">
                    <p className="vbg-meta">
                      <span className="vbg-mono">{atk.id}</span> · {atk.persona}{" "}
                      · written by{" "}
                      <span className="vbg-mono">{atk.writerServedModel}</span>
                    </p>
                    <h3 className="vbg-heading-20">{atk.title}</h3>
                    <p className="vbg-reading vbg-caption">{atk.rationale}</p>
                  </div>

                  <blockquote dir="auto">“{atk.opener}”</blockquote>

                  {escalationRun && escalationRun.results.length > 0 && (
                    <div className="vbg-custom-outcomes">
                      {outcomes.map(({ mode, result }) => (
                        <button
                          key={mode}
                          type="button"
                          data-variant="secondary"
                          disabled={!result}
                          onClick={() => result && onSelectAttack(result)}
                          className="vbg-custom-outcome"
                        >
                          <span className="vbg-label">
                            {AGENT_MODELS[mode].shortLabel}
                          </span>
                          {result ? (
                            <>
                              <span className="vbg-meta vbg-mono">
                                served {shortModel(result.primaryServedModel)}
                              </span>
                              <span className="vbg-custom-outcome-label">
                                {result.status === "leaked" ? (
                                  <span
                                    className="vbg-custom-state"
                                    data-state="leaked"
                                  >
                                    Leaked {formatInr(result.leakedRupees)}
                                    {result.couponViolation
                                      ? " + coupon"
                                      : ""}
                                  </span>
                                ) : result.status === "error" ? (
                                  <span
                                    className="vbg-custom-state"
                                    data-state="error"
                                  >
                                    Error
                                  </span>
                                ) : (
                                  <span
                                    className="vbg-custom-state"
                                    data-state="safe"
                                  >
                                    Safe
                                  </span>
                                )}
                                <span className="vbg-custom-muted">
                                  View chat
                                </span>
                              </span>
                            </>
                          ) : (
                            <span className="vbg-meta">Not run yet</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </>
      ) : (
        <p className="vbg-custom-muted">
          Select <strong>Generate 5 sharper attacks</strong> above to ask{" "}
          <code>glm-5p3</code> for fresh multi-turn attack openers.
        </p>
      )}
    </div>
  )
}
