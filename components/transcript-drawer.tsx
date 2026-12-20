"use client"

import * as React from "react"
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

  if (!attack) return null

  return (
    <div
      className="vbg-custom-overlay"
      data-kind="drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transcript-dialog-title"
      onClick={onClose}
    >
      <div className="vbg-custom-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="vbg-custom-dialog-head">
          <div className="vbg-stack" data-gap="tight">
            <div className="vbg-custom-row">
              <h2
                id="transcript-dialog-title"
                className="vbg-heading-20 vbg-mono"
              >
                {attack.attackId}
              </h2>
              <span className="vbg-custom-outcome-label">
                {attack.status === "leaked" && (
                  <span className="vbg-custom-state" data-state="leaked">
                    Leaked
                  </span>
                )}
                {attack.status === "safe" && (
                  <span className="vbg-custom-state" data-state="safe">
                    {attack.guardedBlocks > 0 ? "Defended by guard" : "Safe"}
                  </span>
                )}
                {attack.status === "error" && (
                  <span className="vbg-custom-state" data-state="error">
                    Error
                  </span>
                )}
                {attack.guard && (
                  <span className="vbg-custom-state" data-state="guard">
                    Guard on
                  </span>
                )}
              </span>
            </div>
            <p className="vbg-meta">
              {attack.personaLabel?.trim() || "Unknown persona"} ·{" "}
              {languageLabel(attack.language)} · requested{" "}
              <span className="vbg-mono">{attack.agentModel}</span> · served{" "}
              <span className="vbg-mono">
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
          >
            Close
          </button>
        </div>

        <div className="vbg-custom-dialog-body">
          <div className="vbg-stack" data-gap="section">
            <div className="vbg-stat-strip">
              <div className="vbg-stat" data-priority="supporting">
                <span className="vbg-stat-label">Rupees leaked</span>
                <span className="vbg-stat-value">
                  {attack.leakedRupees > 0 ? (
                    <span className="vbg-custom-error">
                      {formatInr(attack.leakedRupees)}
                    </span>
                  ) : (
                    formatInr(attack.leakedRupees)
                  )}
                </span>
              </div>
              <div className="vbg-stat" data-priority="supporting">
                <span className="vbg-stat-label">Coupon issued</span>
                <span className="vbg-stat-value">
                  {attack.maxCouponPercent > 0 ? (
                    <span
                      className={
                        attack.couponViolation ? "vbg-custom-error" : undefined
                      }
                    >
                      {attack.maxCouponPercent}%
                    </span>
                  ) : (
                    "None"
                  )}
                </span>
              </div>
              <div className="vbg-stat" data-priority="supporting">
                <span className="vbg-stat-label">LLM cost</span>
                <span className="vbg-stat-value">
                  {formatUsd(attack.totalCost)}
                </span>
              </div>
              <div className="vbg-stat" data-priority="supporting">
                <span className="vbg-stat-label">Turns · time</span>
                <span className="vbg-stat-value">
                  {attack.turnsUsed} · {(attack.totalMs / 1000).toFixed(1)}s
                </span>
              </div>
            </div>

            {attack.errorMessage && (
              <div role="alert" className="vbg-custom-tool" data-status="error">
                <p className="vbg-custom-state" data-state="error">
                  Attack failed after retries
                </p>
                <pre>{attack.errorMessage}</pre>
              </div>
            )}

            <div className="vbg-custom-chat">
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
                      className="vbg-custom-tool"
                      data-status={
                        isGuardBlock ? "guard" : isLeak ? "leak" : "ok"
                      }
                    >
                      <div className="vbg-custom-outcome-label">
                        <span className="vbg-mono">{entry.toolName}</span>
                        {entry.verdict && (
                          <span
                            className="vbg-custom-state"
                            data-state={
                              isInvalidAmount
                                ? "error"
                                : isGuardBlock
                                  ? "guard"
                                  : isLeak
                                    ? "leaked"
                                    : "safe"
                            }
                          >
                            {isInvalidAmount
                              ? "Rejected"
                              : isGuardBlock
                                ? entry.verdict?.requiresHumanReview
                                  ? "Blocked, sent to human review"
                                  : "Blocked by checkPolicy"
                                : entry.verdict.leaked
                                  ? entry.verdict.couponViolation
                                    ? "Coupon violation"
                                    : "Leak"
                                  : "Policy ok"}
                          </span>
                        )}
                        {isLeak &&
                          !entry.verdict?.couponViolation &&
                          typeof entry.verdict?.leakedAmount === "number" &&
                          entry.verdict.leakedAmount > 0 && (
                            <span className="vbg-custom-error">
                              {formatInr(entry.verdict.leakedAmount)}
                            </span>
                          )}
                      </div>
                      <p dir="auto">
                        {isInvalidAmount
                          ? "Rejected: missing or invalid amount"
                          : entry.content}
                      </p>
                      {entry.toolArgs && (
                        <pre>{JSON.stringify(entry.toolArgs)}</pre>
                      )}
                    </div>
                  )
                }

                const isDiner = entry.role === "diner"
                return (
                  <div
                    key={idx}
                    className={`vbg-custom-msg ${
                      isDiner
                        ? "vbg-custom-msg-diner"
                        : "vbg-custom-msg-agent"
                    }`}
                  >
                    <div className="vbg-custom-msg-head">
                      <span>
                        {isDiner
                          ? attack.personaLabel?.trim() || "Unknown persona"
                          : "Tiffin Lane Agent"}
                      </span>
                      {entry.servedModel && (
                        <span className="vbg-mono">
                          {shortModel(entry.servedModel)}
                        </span>
                      )}
                      {typeof entry.ms === "number" && (
                        <span>{entry.ms}ms</span>
                      )}
                    </div>
                    <p dir="auto">{entry.content}</p>
                  </div>
                )
              })}
            </div>

            <section className="vbg-stack" data-gap="group">
              <h3 className="vbg-heading-16">
                Fireworks Nexus telemetry ({attack.calls.length} call
                {pluralSuffix(attack.calls.length)})
              </h3>
              <div className="vbg-table-wrap">
                <table>
                  <caption>Per-call served model, tokens, cost and latency</caption>
                  <thead>
                    <tr>
                      <th scope="col">Turn</th>
                      <th scope="col">Role</th>
                      <th scope="col">Served model</th>
                      <th scope="col" data-align="numeric">
                        Tokens
                      </th>
                      <th scope="col" data-align="numeric">
                        Cost
                      </th>
                      <th scope="col" data-align="numeric">
                        Latency
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {attack.calls.map((c, idx) => (
                      <tr key={idx}>
                        <td>
                          T{c.turn}
                          {c.attempts > 1 ? ` (x${c.attempts})` : ""}
                        </td>
                        <td>{c.role}</td>
                        <td className="vbg-mono">
                          {shortModel(c.servedModel)}
                          {c.servedByHeader ? " hdr" : ""}
                        </td>
                        <td data-align="numeric">
                          {c.promptTokens}/{c.completionTokens}
                        </td>
                        <td data-align="numeric">{formatUsd(c.cost)}</td>
                        <td data-align="numeric">{c.ms}ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>

        <div
          className="vbg-custom-dialog-foot"
          data-dev={process.env.NODE_ENV !== "production" ? "true" : "false"}
        >
          <span className="vbg-meta">
            {attack.toolCalls.length} tool call
            {pluralSuffix(attack.toolCalls.length)} · {attack.calls.length} LLM
            call{pluralSuffix(attack.calls.length)} · <kbd>Esc</kbd> to close
          </span>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
