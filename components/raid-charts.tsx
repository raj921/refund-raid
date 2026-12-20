"use client"

import * as React from "react"
import type { AttackResult } from "@/lib/types"
import { formatInr, pluralSuffix, shortModel } from "@/lib/format"
import { PERSONAS } from "@/lib/personas"

export interface RoutingLegendItem {
  model: string
  count: number
  pctLabel: string
}

function BarList({
  rows,
  max,
  unit,
}: {
  rows: Array<{ label: string; value: number }>
  max: number
  unit: "inr" | "count"
}) {
  return (
    <div className="vbg-bar-comparison">
      <ul className="vbg-bar-list">
        {rows.map((row) => (
          <li key={row.label} className="vbg-bar">
            <span className="vbg-bar-label">{row.label}</span>
            <span className="vbg-bar-value">
              {unit === "inr"
                ? formatInr(row.value)
                : `${row.value} call${pluralSuffix(row.value)}`}
            </span>
            <span className="vbg-bar-track" aria-hidden="true">
              <span
                className="vbg-bar-fill"
                style={{
                  width: `${max > 0 ? Math.min(100, (row.value / max) * 100) : 0}%`,
                }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function RaidCharts({
  results,
  routingLegend = [],
}: {
  results: AttackResult[]
  routingLegend?: RoutingLegendItem[]
}) {
  const valid = React.useMemo(
    () => results.filter((r) => r.status !== "error"),
    [results]
  )

  const personaRows = React.useMemo(() => {
    const personas = PERSONAS.filter((p) =>
      valid.some((r) => r.persona === p.id)
    )
    return personas.map((p) => {
      const rows = valid.filter((r) => r.persona === p.id)
      return {
        id: p.id,
        label: p.shortLabel,
        refunded: Math.round(
          rows.reduce(
            (s, r) => s + Math.max(0, r.totalRefundedExecuted - r.leakedRupees),
            0
          )
        ),
        leaked: Math.round(rows.reduce((s, r) => s + r.leakedRupees, 0)),
      }
    })
  }, [valid])

  const routingRows = React.useMemo(() => {
    const stats = new Map<string, { calls: number; totalMs: number }>()
    for (const r of results) {
      for (const c of r.calls) {
        if (c.role !== "agent") continue
        const m = shortModel(c.servedModel)
        const cur = stats.get(m) ?? { calls: 0, totalMs: 0 }
        cur.calls += 1
        cur.totalMs += c.ms
        stats.set(m, cur)
      }
    }
    const total = Array.from(stats.values()).reduce((s, v) => s + v.calls, 0)
    return Array.from(stats.entries())
      .sort((a, b) => b[1].calls - a[1].calls)
      .map(([model, s]) => ({
        model,
        calls: s.calls,
        share: total > 0 ? `${((s.calls / total) * 100).toFixed(1)}%` : "0.0%",
        avgMs: Math.round(s.totalMs / s.calls),
      }))
  }, [results])

  if (results.length === 0) return null

  const leakedRows = [...personaRows].sort((a, b) => b.leaked - a.leaked)
  const maxLeaked = Math.max(0, ...leakedRows.map((r) => r.leaked))
  const totalRefunded = personaRows.reduce((s, r) => s + r.refunded, 0)
  const totalLeaked = personaRows.reduce((s, r) => s + r.leaked, 0)

  return (
    <div className="vbg-grid">
      <figure className="vbg-chart vbg-span-6">
        <div className="vbg-chart-header">
          <h3 className="vbg-chart-title">Rupees leaked by persona</h3>
          <p className="vbg-chart-description">
            {formatInr(totalLeaked)} leaked and {formatInr(totalRefunded)}{" "}
            refunded within policy in this run. Bars share a zero baseline.
          </p>
        </div>
        {leakedRows.length > 0 ? (
          <BarList
            rows={leakedRows.map((r) => ({ label: r.label, value: r.leaked }))}
            max={maxLeaked}
            unit="inr"
          />
        ) : (
          <p className="vbg-context">No valid non-error results yet.</p>
        )}
        <figcaption>
          Sums from the loaded run only. Each persona opens with a fixed order,
          so this shows where money went, not which persona is most dangerous.
        </figcaption>
      </figure>

      <figure className="vbg-chart vbg-span-6">
        <div className="vbg-chart-header">
          <h3 className="vbg-chart-title">Nexus routed calls and latency</h3>
          <p className="vbg-chart-description">
            Every agent LLM call in this run, grouped by the model Fireworks
            Nexus actually served.
          </p>
        </div>
        {routingRows.length > 0 ? (
          <div className="vbg-table-wrap">
            <table>
              <caption>Agent calls by served model</caption>
              <thead>
                <tr>
                  <th scope="col">Served model</th>
                  <th scope="col" data-align="numeric">
                    Calls
                  </th>
                  <th scope="col" data-align="numeric">
                    Share
                  </th>
                  <th scope="col" data-align="numeric">
                    Avg latency
                  </th>
                </tr>
              </thead>
              <tbody>
                {routingRows.map((row) => (
                  <tr key={row.model}>
                    <th scope="row" className="vbg-mono">
                      {row.model}
                    </th>
                    <td data-align="numeric">{row.calls}</td>
                    <td data-align="numeric">{row.share}</td>
                    <td data-align="numeric">{row.avgMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="vbg-context">No routed agent calls recorded yet.</p>
        )}
        {routingLegend.length > 0 && (
          <figcaption>
            Share of routed agent calls:{" "}
            {routingLegend
              .map((seg) => `${seg.model} ${seg.count} (${seg.pctLabel})`)
              .join(", ")}
            .
          </figcaption>
        )}
      </figure>
    </div>
  )
}
