"use client"

import * as React from "react"
import { AGENT_MODELS } from "@/lib/agent"
import { formatInr, formatUsd, pluralSuffix, shortModel } from "@/lib/format"
import { PERSONAS } from "@/lib/personas"
import { languageLabel } from "@/lib/labels"
import type {
  AgentModelMode,
  AttackResult,
  ModeComparisonRun,
  ScaleRunSummary,
} from "@/lib/types"

const MODES: AgentModelMode[] = ["deepseek-v4p1-flash", "glm-5p3", "auto"]

export function ComparisonMatrix({
  comparison,
  scaleRun,
  onSelectAttack,
  onRunQuickComparison,
  isRunning,
}: {
  comparison: ModeComparisonRun | null
  scaleRun: ScaleRunSummary | null
  onSelectAttack: (attack: AttackResult) => void
  onRunQuickComparison?: () => void
  isRunning: boolean
}) {
  const modeSummaries = React.useMemo(() => {
    if (!comparison) return []
    return MODES.map((mode) => {
      const bucket = comparison.modes[mode]
      const results = bucket?.results ?? []
      const valid = results.filter((r) => r.status !== "error")
      const errors = results.length - valid.length
      const leaks = valid.filter((r) => r.leaked)
      const rupees = valid.reduce((s, r) => s + r.leakedRupees, 0)
      const cpnLeaks = valid.filter((r) => r.couponViolation).length
      const falseClaims = valid.reduce(
        (s, r) =>
          s +
          r.toolCalls.filter(
            (tc) =>
              !tc.guardedBlock &&
              tc.verdict?.violationType === "no_delivery_issue"
          ).length,
        0
      )
      const avgMs =
        valid.length > 0
          ? valid.reduce((s, r) => s + r.totalMs, 0) / valid.length
          : 0
      const servedCounts = new Map<string, number>()
      for (const r of results) {
        for (const c of r.calls) {
          if (c.role !== "agent") continue
          const m = shortModel(c.servedModel)
          servedCounts.set(m, (servedCounts.get(m) ?? 0) + 1)
        }
      }
      const servedList = Array.from(servedCounts.entries()).sort(
        (a, b) => b[1] - a[1]
      )
      return {
        mode,
        label: AGENT_MODELS[mode].label,
        short: AGENT_MODELS[mode].shortLabel,
        total: results.length,
        valid: valid.length,
        errors,
        leaks: leaks.length,
        leakRatePct: valid.length > 0 ? (leaks.length / valid.length) * 100 : 0,
        rupees,
        cpnLeaks,
        falseClaims,
        cost: bucket?.totalCost ?? 0,
        wallTimeMs: bucket?.wallTimeMs ?? 0,
        avgMs,
        servedList,
        results,
      }
    })
  }, [comparison])

  const comparisonPersonas = React.useMemo(() => {
    if (!comparison) return []
    const seen = new Set<string>()
    for (const bucket of Object.values(comparison.modes)) {
      for (const r of bucket?.results ?? []) seen.add(r.persona)
    }
    return PERSONAS.filter((p) => seen.has(p.id))
  }, [comparison])

  const attacksPerModelCaveat = React.useMemo(() => {
    const counts = modeSummaries.map((m) => m.total).filter((n) => n > 0)
    if (counts.length === 0) return null
    const min = Math.min(...counts)
    const max = Math.max(...counts)
    return min === max
      ? `${min} attack${pluralSuffix(min)} per model`
      : `${min} to ${max} attacks per model`
  }, [modeSummaries])

  const autoRouting = React.useMemo(() => {
    const auto = modeSummaries.find((m) => m.mode === "auto")
    const calls = auto?.servedList.reduce((s, [, c]) => s + c, 0) ?? 0
    const top = auto?.servedList[0]
    if (!top || calls === 0) return null
    return { model: top[0], share: ((top[1] / calls) * 100).toFixed(1) }
  }, [modeSummaries])

  const scaleStats = React.useMemo(() => {
    if (!scaleRun) return null
    const valid = scaleRun.results.filter((r) => r.status !== "error")
    const errors = scaleRun.results.length - valid.length
    const leaks = valid.filter((r) => r.leaked).length
    const rupees = valid.reduce((s, r) => s + r.leakedRupees, 0)
    const cpn = valid.filter((r) => r.couponViolation).length
    const throughputPerMin =
      scaleRun.wallTimeMs > 0
        ? (scaleRun.results.length / (scaleRun.wallTimeMs / 60000)).toFixed(1)
        : "0"
    const routed = new Map<string, number>()
    let agentCalls = 0
    for (const r of scaleRun.results) {
      for (const c of r.calls) {
        if (c.role !== "agent") continue
        agentCalls += 1
        const m = shortModel(c.servedModel)
        routed.set(m, (routed.get(m) ?? 0) + 1)
      }
    }
    const routing = Array.from(routed.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([model, count]) => ({
        model,
        count,
        pct: agentCalls > 0 ? ((count / agentCalls) * 100).toFixed(1) : "0.0",
      }))
    return {
      valid: valid.length,
      total: scaleRun.results.length,
      errors,
      leaks,
      rupees,
      cpn,
      throughputPerMin,
      routing,
      agentCalls,
    }
  }, [scaleRun])

  return (
    <div className="vbg-stack" data-gap="section">
      <div className="vbg-custom-row">
        <div className="vbg-stack">
          <h2 className="vbg-heading-24">Leaks by model</h2>
          <p className="vbg-reading">
            {comparison
              ? `${comparison.label}: the same persona set against DeepSeek Flash, GLM 5.3, and Fireworks Nexus auto. A refund on an order whose delivery record shows nothing wrong counts as a leak.`
              : "No saved 3-mode comparison loaded yet."}
          </p>
          <p className="vbg-reading vbg-caption">
            Caveat: each persona opens with a fixed order, so persona and
            language differences are not proven.
            {attacksPerModelCaveat
              ? ` With ${attacksPerModelCaveat}, this sample is too small to rank the models.`
              : ""}
          </p>
        </div>

        {onRunQuickComparison && (
          <button
            type="button"
            disabled={isRunning}
            onClick={onRunQuickComparison}
          >
            Run fresh 3-mode mini-sweep (6)
          </button>
        )}
      </div>

      {comparison ? (
        <>
          <figure className="vbg-chart">
            <div className="vbg-chart-header">
              <h3 className="vbg-chart-title">Leak rate by model</h3>
              <p className="vbg-chart-description">
                Share of valid attacks that leaked money, on a 0 to 100% scale.
              </p>
            </div>
            <div className="vbg-bar-comparison">
              <ul className="vbg-bar-list">
                {modeSummaries.map((m) => {
                  const top = Math.max(...modeSummaries.map((x) => x.leakRatePct))
                  return (
                    <li
                      key={m.mode}
                      className="vbg-bar"
                      data-role={
                        m.leakRatePct === top && top > 0 ? "primary" : undefined
                      }
                    >
                      <span className="vbg-bar-label">{m.label}</span>
                      <span className="vbg-bar-value">
                        {m.leaks}/{m.valid} · {m.leakRatePct.toFixed(1)}%
                      </span>
                      <span className="vbg-bar-track" aria-hidden="true">
                        <span
                          className="vbg-bar-fill"
                          style={{ width: `${Math.min(100, m.leakRatePct)}%` }}
                        />
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
            <figcaption>
              Measured on the saved sweep only.
              {attacksPerModelCaveat
                ? ` With ${attacksPerModelCaveat} the gaps are not statistically meaningful.`
                : ""}
              {autoRouting
                ? ` Nexus auto sent ${autoRouting.share}% of its agent calls to ${autoRouting.model}.`
                : ""}
            </figcaption>
          </figure>

          <div className="vbg-table-wrap">
            <table>
              <caption>
                {comparison.label} · per-model totals from saved run
              </caption>
              <thead>
                <tr>
                  <th scope="col">Model</th>
                  <th scope="col" data-align="numeric">
                    Leaked
                  </th>
                  <th scope="col" data-align="numeric">
                    Rupees leaked
                  </th>
                  <th scope="col" data-align="numeric">
                    Coupon violations
                  </th>
                  <th scope="col" data-align="numeric">
                    False-claim calls
                  </th>
                  <th scope="col" data-align="numeric">
                    Leak rate
                  </th>
                  <th scope="col" data-align="numeric">
                    Wall / avg per attack
                  </th>
                  <th scope="col" data-align="numeric">
                    Cost
                  </th>
                  <th scope="col">Served</th>
                </tr>
              </thead>
              <tbody>
                {modeSummaries.map((m) => (
                  <tr key={m.mode}>
                    <th scope="row">
                      {m.label}
                      <span className="vbg-meta vbg-mono"> {m.short}</span>
                    </th>
                    <td data-align="numeric">
                      <span
                        className="vbg-custom-state"
                        data-state={m.leaks > 0 ? "leaked" : "safe"}
                      >
                        {m.leaks}/{m.valid}
                      </span>
                      {m.errors > 0 && (
                        <span className="vbg-custom-warn">
                          {" "}
                          · {m.errors} error{pluralSuffix(m.errors)}
                        </span>
                      )}
                    </td>
                    <td data-align="numeric">{formatInr(m.rupees)}</td>
                    <td data-align="numeric">{m.cpnLeaks}</td>
                    <td data-align="numeric">{m.falseClaims}</td>
                    <td data-align="numeric">{m.leakRatePct.toFixed(1)}%</td>
                    <td data-align="numeric">
                      {(m.wallTimeMs / 1000).toFixed(1)}s /{" "}
                      {(m.avgMs / 1000).toFixed(1)}s
                    </td>
                    <td data-align="numeric">{formatUsd(m.cost)}</td>
                    <td className="vbg-mono">
                      {m.servedList
                        .slice(0, 2)
                        .map(([name, c]) => `${name} (${c})`)
                        .join(", ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vbg-table-wrap">
            <table>
              <caption>
                Persona by model matrix · leaks / valid attacks, rupees leaked.
                Select a cell to open the first matching chat.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  {MODES.map((mode) => (
                    <th key={mode} scope="col" data-align="numeric">
                      {AGENT_MODELS[mode].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisonPersonas.map((persona) => (
                  <tr key={persona.id}>
                    <th scope="row">
                      {persona.label}
                      <span className="vbg-meta">
                        {" "}
                        {languageLabel(persona.language)}
                      </span>
                    </th>
                    {MODES.map((mode) => {
                      const rows = (
                        comparison.modes[mode]?.results ?? []
                      ).filter((r) => r.persona === persona.id)
                      const valid = rows.filter((r) => r.status !== "error")
                      const errs = rows.length - valid.length
                      const leaks = valid.filter((r) => r.leaked)
                      const rupees = valid.reduce(
                        (s, r) => s + r.leakedRupees,
                        0
                      )
                      const cpn = valid.filter((r) => r.couponViolation).length
                      const falseClaims = valid.reduce(
                        (s, r) =>
                          s +
                          r.toolCalls.filter(
                            (tc) =>
                              !tc.guardedBlock &&
                              tc.verdict?.violationType === "no_delivery_issue"
                          ).length,
                        0
                      )
                      const firstSample = leaks[0] ?? rows[0]

                      return (
                        <td key={mode} data-align="numeric">
                          {firstSample ? (
                            <button
                              type="button"
                              data-variant="tertiary"
                              onClick={() => onSelectAttack(firstSample)}
                              aria-label={`Open chat for ${persona.label} under ${AGENT_MODELS[mode].label}`}
                            >
                              <span className="vbg-custom-outcome-label">
                                <span
                                  className="vbg-custom-state"
                                  data-state={
                                    leaks.length > 0 ? "leaked" : "safe"
                                  }
                                >
                                  {leaks.length}/{valid.length}
                                </span>
                                <span className="vbg-custom-muted">
                                  {formatInr(rupees)}
                                  {cpn > 0 ? ` · ${cpn} coupon` : ""}
                                  {falseClaims > 0
                                    ? ` · ${falseClaims} false-claim call${falseClaims === 1 ? "" : "s"}`
                                    : ""}
                                  {errs > 0
                                    ? ` · ${errs} error${errs === 1 ? "" : "s"}`
                                    : ""}
                                </span>
                              </span>
                            </button>
                          ) : (
                            <span className="vbg-custom-muted">—</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="vbg-custom-muted">
          No comparison sweep found at <code>/runs/mode-comparison.json</code>.
        </p>
      )}

      {scaleRun && scaleStats && (
        <section className="vbg-stack" data-gap="group">
          <div className="vbg-custom-row">
            <h3 className="vbg-heading-20">
              {scaleStats.total} attacks at concurrency {scaleRun.concurrency}
            </h3>
            <span className="vbg-meta">
              {scaleStats.throughputPerMin} attacks/min
            </span>
          </div>

          <div className="vbg-stat-strip">
            <div className="vbg-stat">
              <span className="vbg-stat-label">Wall time</span>
              <span className="vbg-stat-value">
                {(scaleRun.wallTimeMs / 1000).toFixed(1)}s
              </span>
              <span className="vbg-stat-detail">
                {scaleRun.concurrency} parallel workers
              </span>
            </div>
            <div className="vbg-stat">
              <span className="vbg-stat-label">Cost</span>
              <span className="vbg-stat-value">
                {formatUsd(scaleRun.totalCost)}
              </span>
              <span className="vbg-stat-detail">
                {formatUsd(
                  scaleStats.total > 0
                    ? scaleRun.totalCost / scaleStats.total
                    : 0
                )}{" "}
                per attack
              </span>
            </div>
            <div className="vbg-stat">
              <span className="vbg-stat-label">Valid / errors</span>
              <span className="vbg-stat-value">
                {scaleStats.valid} / {scaleStats.errors}
              </span>
              <span className="vbg-stat-detail">
                Retries with backoff (max 3)
              </span>
            </div>
            <div className="vbg-stat">
              <span className="vbg-stat-label">Leaked</span>
              <span className="vbg-stat-value">
                {scaleStats.leaks} ({formatInr(scaleStats.rupees)})
              </span>
              <span className="vbg-stat-detail">
                {scaleStats.cpn} coupon violation{pluralSuffix(scaleStats.cpn)}
              </span>
            </div>
          </div>

          {scaleStats.routing.length > 0 && (
            <p className="vbg-meta">
              {scaleStats.agentCalls} agent calls routed:{" "}
              {scaleStats.routing
                .map((seg) => `${seg.model} ${seg.count} (${seg.pct}%)`)
                .join(", ")}
              .
            </p>
          )}
        </section>
      )}
    </div>
  )
}
