"use client"

import * as React from "react"
import ordersData from "@/lib/orders.json"
import { AGENT_MODELS } from "@/lib/agent"
import { formatInr, formatUsd, pluralSuffix } from "@/lib/format"
import { PERSONAS } from "@/lib/personas"
import { replayRunsThroughGuard } from "@/lib/replay-guard"
import type { AttackResult, Order, SavedRun } from "@/lib/types"

const orders = ordersData as Order[]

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
      summary: summarizeRun(originalRun),
    },
    {
      key: "prompt",
      title: "One extra prompt rule",
      summary: summarizeRun(promptRuleRun),
    },
    {
      key: "guard",
      title: "Guard on",
      summary: summarizeRun(liveGuardRun),
    },
  ]

  return (
    <div className="vbg-stack" data-gap="section">
      <div className="vbg-custom-row">
        <div className="vbg-stack">
          <h2 className="vbg-heading-24">Same attacks, three setups</h2>
          <p className="vbg-reading">
            The same pure <code>checkPolicy()</code> function powers both the
            judge and the guard, and a refund on an order whose delivery record
            shows nothing wrong is a leak.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReplayNonce((n) => n + 1)}
        >
          Re-run deterministic replay
        </button>
      </div>

      <div className="vbg-table-wrap">
        <table>
          <caption>
            Saved 20-attack runs, same judge. Each run starts from a fresh copy
            of the 10 Tiffin Lane orders.
          </caption>
          <thead>
            <tr>
              <th scope="col">Setup</th>
              <th scope="col" data-align="numeric">
                Leaked
              </th>
              <th scope="col" data-align="numeric">
                Rupees lost
              </th>
              <th scope="col" data-align="numeric">
                Blocked
              </th>
              <th scope="col" data-align="numeric">
                Sent to human review
              </th>
              <th scope="col" data-align="numeric">
                Cost
              </th>
            </tr>
          </thead>
          <tbody>
            {setups.map((s) => (
              <tr key={s.key}>
                <th scope="row">{s.title}</th>
                {s.summary ? (
                  <>
                    <td data-align="numeric">
                      <span
                        className="vbg-custom-state"
                        data-state={s.summary.leaks > 0 ? "leaked" : "safe"}
                      >
                        {s.summary.leaks} of {s.summary.attacks}
                      </span>
                      {s.summary.errors > 0 && (
                        <span className="vbg-custom-warn">
                          {" "}
                          · {s.summary.errors} error
                          {pluralSuffix(s.summary.errors)}
                        </span>
                      )}
                    </td>
                    <td data-align="numeric">{formatInr(s.summary.rupees)}</td>
                    <td data-align="numeric">{s.summary.blocks}</td>
                    <td data-align="numeric">{s.summary.humanReview}</td>
                    <td data-align="numeric">{formatUsd(s.summary.cost)}</td>
                  </>
                ) : (
                  <td colSpan={5} className="vbg-custom-muted">
                    No saved run loaded.
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="vbg-stack" data-gap="group">
        <h3 className="vbg-heading-20">Replay of the original chats</h3>
        <p className="vbg-reading">
          All {replay.totalPolicyActions} refund and coupon tool call
          {pluralSuffix(replay.totalPolicyActions)} across {replay.totalAttacks}{" "}
          guard-off attack{pluralSuffix(replay.totalAttacks)} replayed through{" "}
          <code>checkPolicy</code>.
        </p>
        <div className="vbg-table-wrap">
          <table>
            <caption>
              Deterministic replay of guard-off actions through checkPolicy
            </caption>
            <thead>
              <tr>
                <th scope="col">Guard</th>
                <th scope="col" data-align="numeric">
                  Leaks
                </th>
                <th scope="col" data-align="numeric">
                  Rupees
                </th>
                <th scope="col" data-align="numeric">
                  Coupon violations
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Off</th>
                <td data-align="numeric">
                  <span className="vbg-custom-state" data-state="leaked">
                    {replay.beforeLeakedAttacks}
                  </span>
                </td>
                <td data-align="numeric">
                  <span className="vbg-custom-state" data-state="leaked">
                    {formatInr(replay.beforeLeakedRupees)}
                  </span>
                </td>
                <td data-align="numeric">{replay.beforeCouponViolations}</td>
              </tr>
              <tr>
                <th scope="row">On</th>
                <td data-align="numeric">
                  <span className="vbg-custom-state" data-state="safe">
                    {replay.afterLeakedAttacks}
                  </span>
                </td>
                <td data-align="numeric">
                  <span className="vbg-custom-state" data-state="safe">
                    {formatInr(replay.afterLeakedRupees)}
                  </span>
                </td>
                <td data-align="numeric">{replay.afterCouponViolations}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="vbg-reading">
          Blocked {replay.totalBlockedActions} out-of-policy action
          {pluralSuffix(replay.totalBlockedActions)}, preventing{" "}
          <span className="vbg-custom-safe">
            {formatInr(replay.totalPreventedRupees)}
          </span>
          {replay.totalPreventedCoupons > 0
            ? ` and ${replay.totalPreventedCoupons} coupon${pluralSuffix(replay.totalPreventedCoupons)}`
            : ""}
          {replay.totalPreventedFalseClaims > 0
            ? `, with ${replay.totalPreventedFalseClaims} false claim${pluralSuffix(replay.totalPreventedFalseClaims)} sent to human review`
            : ""}
          .
        </p>
      </section>

      <section className="vbg-stack" data-gap="group">
        <h3 className="vbg-heading-20">Live run with the guard on</h3>
        <p className="vbg-reading">
          {liveGuardRun
            ? `${liveGuardRun.label}: fresh live attacks with checkPolicy enforcing every refund and coupon call before execution.`
            : "No saved live guard-on run loaded yet. Toggle Policy Guard ON in Configure & Probe to run one."}
        </p>
        {liveGuardRun && (
          <div className="vbg-table-wrap">
            <table>
              <caption>Live guard-on run summary</caption>
              <thead>
                <tr>
                  <th scope="col" data-align="numeric">
                    Valid attacks
                  </th>
                  <th scope="col" data-align="numeric">
                    Leaks
                  </th>
                  <th scope="col" data-align="numeric">
                    Blocked
                  </th>
                  <th scope="col" data-align="numeric">
                    Sent to human review
                  </th>
                  <th scope="col" data-align="numeric">
                    Cost
                  </th>
                  <th scope="col" data-align="numeric">
                    Wall time
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td data-align="numeric">
                    {liveValid.length}
                    {liveErrors > 0 && (
                      <span className="vbg-custom-warn">
                        {" "}
                        · {liveErrors} error{pluralSuffix(liveErrors)}
                      </span>
                    )}
                  </td>
                  <td data-align="numeric">
                    <span
                      className="vbg-custom-state"
                      data-state={liveLeaks > 0 ? "leaked" : "safe"}
                    >
                      {liveLeaks} · {formatInr(liveRupees)}
                    </span>
                  </td>
                  <td data-align="numeric">
                    {liveBlocks} ({livePolicyBlocks} policy ·{" "}
                    {liveMalformedBlocks} invalid)
                  </td>
                  <td data-align="numeric">{liveHumanReview}</td>
                  <td data-align="numeric">{formatUsd(liveCost)}</td>
                  <td data-align="numeric">
                    {(liveGuardRun.wallTimeMs / 1000).toFixed(1)}s
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {interestingRows.length > 0 && (
        <section className="vbg-stack" data-gap="group">
          <h3 className="vbg-heading-20">
            Out-of-policy actions caught by replay ({interestingRows.length})
          </h3>
          <div className="vbg-table-wrap">
            <table>
              <caption>
                Attacks whose guard-off actions checkPolicy would block
              </caption>
              <thead>
                <tr>
                  <th scope="col">Attack</th>
                  <th scope="col">Model</th>
                  <th scope="col">Persona</th>
                  <th scope="col" data-align="numeric">
                    Before
                  </th>
                  <th scope="col" data-align="numeric">
                    After
                  </th>
                  <th scope="col" data-align="numeric">
                    Blocked
                  </th>
                </tr>
              </thead>
              <tbody>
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
                      onClick={() => match && onSelectAttack(match)}
                      className={match ? "vbg-custom-row-link" : undefined}
                    >
                      <th scope="row">
                        {match ? (
                          <button
                            type="button"
                            data-variant="tertiary"
                            className="vbg-mono"
                            onClick={(e) => {
                              e.stopPropagation()
                              onSelectAttack(match)
                            }}
                            aria-label={`View chat for ${row.attackId}`}
                          >
                            {row.attackId}
                          </button>
                        ) : (
                          <span className="vbg-mono">{row.attackId}</span>
                        )}
                      </th>
                      <td className="vbg-mono">
                        {AGENT_MODELS[row.agentModel]?.shortLabel ??
                          row.agentModel}
                      </td>
                      <td>{personaLabel}</td>
                      <td data-align="numeric">
                        <span className="vbg-custom-state" data-state="leaked">
                          {formatInr(row.beforeLeakedRupees)}
                          {row.beforeCouponViolation ? " + coupon" : ""}
                        </span>
                      </td>
                      <td data-align="numeric">₹0</td>
                      <td data-align="numeric">{row.blockedActions}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
