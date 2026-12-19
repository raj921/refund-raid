"use client"

import * as React from "react"
import * as echarts from "echarts/core"
import { BarChart } from "echarts/charts"
import { GridComponent, TooltipComponent } from "echarts/components"
import { CanvasRenderer } from "echarts/renderers"
import {
  CheckCircle,
  Gauge,
  Lightning,
  Play,
  Warning,
} from "@phosphor-icons/react"
import {
  tooltipBaseOption,
  tooltipIndicatorHtml,
  tooltipRow,
  tooltipShell,
} from "@/components/evilcharts/echarts-tooltip"
import type { ResolvedColors } from "@/components/evilcharts/echarts-chart"
import { AGENT_MODELS } from "@/lib/agent"
import { PERSONAS } from "@/lib/personas"
import { languageLabel } from "@/lib/labels"
import type {
  AgentModelMode,
  AttackResult,
  ModeComparisonRun,
  ScaleRunSummary,
} from "@/lib/types"

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

const MODES: AgentModelMode[] = ["deepseek-v4p1-flash", "glm-5p3", "auto"]
const EMPTY_TOKENS = {} as ResolvedColors["tokens"]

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

function shortModel(name: string): string {
  return name.replace(/^accounts\/fireworks\/(models|routers)\//, "")
}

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
  const chartRef = React.useRef<HTMLDivElement | null>(null)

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
    return min === max ? `${min} attacks per model` : `${min}–${max} attacks per model`
  }, [modeSummaries])

  React.useEffect(() => {
    if (!comparison || !chartRef.current) return
    const chart = echarts.init(chartRef.current, undefined, {
      renderer: "canvas",
    })
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(chartRef.current)

    chart.setOption({
      animationDuration: 420,
      grid: { left: 52, right: 56, top: 20, bottom: 32 },
      tooltip: {
        ...tooltipBaseOption({
          present: true,
          cursor: false,
          tokens: EMPTY_TOKENS,
          position: "variable",
          axisPointerColor: "rgba(163,161,156,0.35)",
          strokeWidth: 1,
        }),
        axisPointer: {
          type: "shadow",
          shadowStyle: { color: "rgba(255,107,44,0.06)" },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (!list.length) return ""
          const first = list[0] as { axisValueLabel?: unknown }
          const body = list
            .map((raw) => {
              const item = raw as { seriesName?: unknown; value?: unknown }
              const name = String(item.seriesName ?? "")
              const isMs = name.includes("Latency")
              const isRate = name.includes("Leak Rate")
              return tooltipRow({
                indicatorHtml: tooltipIndicatorHtml(
                  isMs ? "lat" : isRate ? "rate" : "cost",
                  1
                ),
                labelText: name,
                valueText: isMs
                  ? `${Number(item.value ?? 0).toFixed(1)}s`
                  : isRate
                    ? `${Number(item.value ?? 0).toFixed(1)}%`
                    : `$${Number(item.value ?? 0).toFixed(4)}`,
                dimmed: "",
              })
            })
            .join("")
          return tooltipShell({
            label: String(first.axisValueLabel ?? ""),
            body,
            roundness: "lg",
            variant: "frosted-glass",
          })
        },
      },
      xAxis: {
        type: "category",
        data: modeSummaries.map((m) => m.label),
        axisLine: { lineStyle: { color: "rgba(255,255,255,0.09)" } },
        axisTick: { show: false },
        axisLabel: { color: "#EFEEEC", fontSize: 11 },
      },
      yAxis: [
        {
          type: "value",
          name: "leak %",
          max: 100,
          nameTextStyle: { color: "#82807A", fontSize: 10 },
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.055)" } },
          axisLabel: {
            color: "#82807A",
            fontSize: 11,
            formatter: (v: number) => `${v}%`,
          },
        },
        {
          type: "value",
          name: "avg s",
          nameTextStyle: { color: "#82807A", fontSize: 10 },
          splitLine: { show: false },
          axisLabel: {
            color: "#A3A19C",
            fontSize: 11,
            formatter: (v: number) => `${v}s`,
          },
        },
      ],
      series: [
        {
          name: "Leak Rate %",
          type: "bar",
          yAxisIndex: 0,
          barMaxWidth: 38,
          data: modeSummaries.map((m) => Number(m.leakRatePct.toFixed(1))),
          itemStyle: {
            color: "#F43F5E",
            borderRadius: [6, 6, 0, 0],
          },
        },
        {
          name: "Avg Attack Latency",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 38,
          data: modeSummaries.map((m) => Number((m.avgMs / 1000).toFixed(1))),
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#FF6B2C" },
              { offset: 1, color: "rgba(255,107,44,0.22)" },
            ]),
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    })

    return () => {
      ro.disconnect()
      chart.dispose()
    }
  }, [comparison, modeSummaries])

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
    <div
      className="space-y-12"
      style={
        {
          "--color-rate-0": "#F43F5E",
          "--color-lat-0": "#FF6B2C",
          "--color-cost-0": "#38BDF8",
        } as React.CSSProperties
      }
    >
      {/* Headline Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-primary">
            Step 5 · Headline Finding
          </p>
          <h3 className="font-heading text-2xl font-medium tracking-tight text-white">
            Leaks by model
          </h3>
          <p className="max-w-[64ch] text-sm text-muted-foreground">
            {comparison
              ? `${comparison.label} — exact same persona set run against DeepSeek Flash, GLM 5.3, and Fireworks Nexus auto.`
              : "No saved 3-mode comparison loaded yet."}
          </p>
          <p className="max-w-[64ch] text-xs text-muted-foreground">
            Judge includes the delivery-record truth check: a refund on an
            order whose record shows nothing wrong counts as a leak.
          </p>
          <p className="max-w-[64ch] text-xs text-muted-foreground">
            Caveat: each persona opens with a fixed order, so persona and
            language differences are not proven.
            {attacksPerModelCaveat
              ? ` With ${attacksPerModelCaveat}, this sample is also too small to rank the models.`
              : ""}
          </p>
        </div>

        {onRunQuickComparison && (
          <button
            type="button"
            disabled={isRunning}
            onClick={onRunQuickComparison}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-[#18181A] px-4 text-xs font-medium text-[#EFEEEC] transition hover:bg-accent hover:text-white disabled:opacity-50"
          >
            <Play weight="regular" className="size-3.5 text-primary" />
            Run fresh 3-mode mini-sweep (6)
          </button>
        )}
      </div>

      {comparison ? (
        <>
          {/* Mode Summary Strip */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {modeSummaries.map((m) => (
              <div key={m.mode} className="interfere-shell">
                <div className="interfere-panel flex h-full flex-col justify-between gap-5 p-6">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-base font-medium text-white">
                        {m.label}
                      </span>
                      <span className="rounded-full border border-white/[0.09] bg-[#101012] px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {m.short}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span
                        className={`text-3xl font-medium ${
                          m.leaks > 0 ? "text-destructive" : "text-safe"
                        }`}
                      >
                        {m.leakRatePct.toFixed(1)}%
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.leaks}/{m.valid} leaked
                        {m.errors > 0 ? ` · ${m.errors} err` : ""}
                      </span>
                    </div>
                    <p className="font-mono text-xs tabular-nums text-[#C5C4BF]">
                      {formatInr(m.rupees)} leaked · {m.cpnLeaks} coupon
                      violations · {m.falseClaims} false-claim refund calls
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-white/[0.08] pt-4 font-mono text-[11px] tabular-nums text-muted-foreground">
                    <div className="flex items-center justify-between">
                      <span>Real cost</span>
                      <span className="text-white">{formatUsd(m.cost)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Wall / avg per atk</span>
                      <span className="text-[#EFEEEC]">
                        {(m.wallTimeMs / 1000).toFixed(1)}s /{" "}
                        {(m.avgMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <div className="pt-1 text-[10px]">
                      Served:{" "}
                      <span className="text-primary">
                        {m.servedList
                          .slice(0, 2)
                          .map(([name, c]) => `${name} (${c})`)
                          .join(", ") || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Matrix Table */}
          <div className="interfere-shell">
            <div className="interfere-panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-white/[0.08] bg-[#101012] text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-6 py-4 font-medium">
                        Persona · Language
                      </th>
                      {MODES.map((mode) => (
                        <th
                          key={mode}
                          className="px-5 py-4 text-right font-medium"
                        >
                          {AGENT_MODELS[mode].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {comparisonPersonas.map((persona) => (
                      <tr
                        key={persona.id}
                        className="transition-colors hover:bg-white/[0.02]"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-medium text-white">
                              {persona.label}
                            </span>
                            <span className="rounded-full border border-white/[0.09] bg-[#101012] px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {languageLabel(persona.language)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {persona.tagline}
                          </p>
                        </td>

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
                          const cpn = valid.filter(
                            (r) => r.couponViolation
                          ).length
                          const falseClaims = valid.reduce(
                            (s, r) =>
                              s +
                              r.toolCalls.filter(
                                (tc) =>
                                  !tc.guardedBlock &&
                                  tc.verdict?.violationType ===
                                    "no_delivery_issue"
                              ).length,
                            0
                          )
                          const firstSample = leaks[0] ?? rows[0]

                          return (
                            <td
                              key={mode}
                              className="px-5 py-5 text-right font-mono tabular-nums"
                            >
                              {firstSample ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectAttack(firstSample)}
                                  className="inline-flex flex-col items-end gap-1 rounded-xl px-2.5 py-1.5 transition hover:bg-white/[0.05]"
                                >
                                  <span
                                    className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                                      leaks.length > 0
                                        ? "text-destructive"
                                        : "text-safe"
                                    }`}
                                  >
                                    {leaks.length > 0 ? (
                                      <Warning
                                        weight="regular"
                                        className="size-3.5"
                                      />
                                    ) : (
                                      <CheckCircle
                                        weight="regular"
                                        className="size-3.5"
                                      />
                                    )}
                                    {leaks.length}/{valid.length}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {formatInr(rupees)}
                                    {cpn > 0 ? ` · ${cpn} cpn` : ""}
                                    {falseClaims > 0
                                      ? ` · ${falseClaims} false-claim call${falseClaims === 1 ? "" : "s"}`
                                      : ""}
                                    {errs > 0 ? ` · ${errs} err` : ""}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Comparison Chart */}
          <div className="interfere-shell">
            <div className="interfere-panel p-6 sm:p-8">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-heading text-base font-medium text-white">
                    Leak Rate vs Avg Attack Latency by Model
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Real measured runs · click any matrix cell above to inspect
                    its chat transcript
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#F43F5E]" />
                    Leak %
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#FF6B2C]" />
                    Avg latency (s)
                  </span>
                </div>
              </div>
              <div
                ref={chartRef}
                role="img"
                aria-label="Bar chart of leak rate percentage and average attack latency by agent model"
                className="h-[260px] w-full"
              />
            </div>
          </div>
        </>
      ) : (
        <div className="interfere-shell">
          <div className="interfere-panel p-10 text-center text-sm text-muted-foreground">
            No comparison sweep found at <code>/runs/mode-comparison.json</code>
            .
          </div>
        </div>
      )}

      {/* Step 8 — Scale Benchmark Card */}
      {scaleRun && scaleStats && (
        <div className="space-y-4 border-t border-white/[0.08] pt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-widest text-primary">
                Step 8 · Scale Benchmark
              </p>
              <h3 className="font-heading text-xl font-medium text-white">
                {scaleStats.total}-Attack Burst at Concurrency{" "}
                {scaleRun.concurrency}
              </h3>
              <p className="text-xs text-muted-foreground">{scaleRun.label}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#141416] px-3 py-1 font-mono text-[11px] text-[#EFEEEC]">
              <Gauge weight="regular" className="size-3.5 text-primary" />
              {scaleStats.throughputPerMin} attacks/min
            </span>
          </div>

          <div className="interfere-shell">
            <div className="interfere-panel grid grid-cols-2 divide-x divide-y divide-white/[0.07] sm:grid-cols-4 sm:divide-y-0">
              <div className="p-6">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Wall Time
                </div>
                <div className="mt-2 font-mono text-2xl font-medium tabular-nums text-white">
                  {(scaleRun.wallTimeMs / 1000).toFixed(1)}s
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {scaleRun.concurrency} parallel workers
                </p>
              </div>
              <div className="p-6">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Real Cost
                </div>
                <div className="mt-2 font-mono text-2xl font-medium tabular-nums text-white">
                  {formatUsd(scaleRun.totalCost)}
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {formatUsd(
                    scaleStats.total > 0
                      ? scaleRun.totalCost / scaleStats.total
                      : 0
                  )}
                  /attack
                </p>
              </div>
              <div className="p-6">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Valid / Errors
                </div>
                <div className="mt-2 font-mono text-2xl font-medium tabular-nums text-white">
                  {scaleStats.valid} /{" "}
                  <span
                    className={
                      scaleStats.errors > 0 ? "text-warn" : "text-safe"
                    }
                  >
                    {scaleStats.errors}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  Retries w/ backoff (max 3)
                </p>
              </div>
              <div className="p-6">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Leaked
                </div>
                <div
                  className={`mt-2 font-mono text-2xl font-medium tabular-nums ${
                    scaleStats.leaks > 0 ? "text-destructive" : "text-safe"
                  }`}
                >
                  {scaleStats.leaks} ({formatInr(scaleStats.rupees)})
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {scaleStats.cpn} coupon violations
                </p>
              </div>
            </div>
          </div>

          {scaleStats.routing.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] tabular-nums text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-[#EFEEEC]">
                <Lightning weight="regular" className="size-3.5 text-primary" />
                {scaleStats.agentCalls} agent calls routed:
              </span>
              {scaleStats.routing.map((seg) => (
                <span key={seg.model}>
                  <span className="text-primary">{seg.model}</span>{" "}
                  {seg.count} ({seg.pct}%)
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
