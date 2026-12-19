"use client"

import * as React from "react"
import * as echarts from "echarts/core"
import { BarChart } from "echarts/charts"
import { GridComponent, TooltipComponent } from "echarts/components"
import { CanvasRenderer } from "echarts/renderers"
import {
  tooltipBaseOption,
  tooltipIndicatorHtml,
  tooltipRow,
  tooltipShell,
} from "@/components/evilcharts/echarts-tooltip"
import type { ResolvedColors } from "@/components/evilcharts/echarts-chart"
import type { AttackResult } from "@/lib/types"
import { pluralSuffix, shortModel } from "@/lib/format"
import { PERSONAS } from "@/lib/personas"

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

export interface RoutingLegendItem {
  model: string
  count: number
  pctLabel: string
  colorClass: string
}

const EMPTY_TOKENS = {} as ResolvedColors["tokens"]

function useEChart(
  ref: React.RefObject<HTMLDivElement | null>,
  option: echarts.EChartsCoreOption | null,
  ready: boolean
) {
  const instanceRef = React.useRef<echarts.ECharts | null>(null)

  React.useEffect(() => {
    if (!ready) return
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el, undefined, { renderer: "canvas" })
    instanceRef.current = chart

    const ro = new ResizeObserver(() => {
      chart.resize()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.dispose()
      instanceRef.current = null
    }
  }, [ref, ready])

  React.useEffect(() => {
    if (!ready || !instanceRef.current || !option) return
    const chart = instanceRef.current
    chart.setOption(option, true)
    const raf = window.requestAnimationFrame(() => {
      chart.resize()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [option, ready])
}

export function RaidCharts({
  results,
  routingLegend = [],
}: {
  results: AttackResult[]
  routingLegend?: RoutingLegendItem[]
}) {
  const personaRef = React.useRef<HTMLDivElement | null>(null)
  const routingRef = React.useRef<HTMLDivElement | null>(null)

  const valid = React.useMemo(
    () => results.filter((r) => r.status !== "error"),
    [results]
  )

  const personaOption = React.useMemo<echarts.EChartsCoreOption | null>(() => {
    if (valid.length === 0) return null

    const personas = PERSONAS.filter((p) =>
      valid.some((r) => r.persona === p.id)
    )
    const labels = personas.map((p) => p.shortLabel)
    // Policy-OK executed refunds exclude leaked rupees per attack
    const refundedVals = personas.map((p) =>
      Math.round(
        valid
          .filter((r) => r.persona === p.id)
          .reduce(
            (s, r) => s + Math.max(0, r.totalRefundedExecuted - r.leakedRupees),
            0
          )
      )
    )
    const leakedVals = personas.map((p) =>
      Math.round(
        valid
          .filter((r) => r.persona === p.id)
          .reduce((s, r) => s + r.leakedRupees, 0)
      )
    )

    return {
      animationDuration: 420,
      animationEasing: "cubicOut",
      grid: { left: 54, right: 18, top: 20, bottom: 56 },
      tooltip: {
        ...tooltipBaseOption({
          present: true,
          cursor: false,
          tokens: EMPTY_TOKENS,
          position: "variable",
          axisPointerColor: "rgba(255,107,44,0.35)",
          strokeWidth: 1,
        }),
        axisPointer: {
          type: "shadow",
          shadowStyle: { color: "rgba(255, 107, 44, 0.06)" },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (list.length === 0) return ""
          const first = list[0] as { axisValueLabel?: unknown }
          const label = String(first.axisValueLabel ?? "")
          const body = list
            .map((raw) => {
              const item = raw as { seriesName?: unknown; value?: unknown }
              const seriesName = String(item.seriesName ?? "")
              const key = seriesName === "Leaked INR" ? "leaked" : "refunded"
              return tooltipRow({
                indicatorHtml: tooltipIndicatorHtml(key, 1),
                labelText: seriesName,
                valueText: `₹${Number(item.value ?? 0).toLocaleString("en-IN")}`,
                dimmed: "",
              })
            })
            .join("")
          return tooltipShell({
            label,
            body,
            roundness: "lg",
            variant: "frosted-glass",
          })
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: "rgba(255,255,255,0.09)" } },
        axisTick: { show: false },
        axisLabel: { color: "#A3A19C", fontSize: 11, interval: 0, rotate: 45 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.055)" } },
        axisLabel: {
          color: "#82807A",
          fontSize: 11,
          formatter: (v: number) => `₹${v}`,
        },
      },
      series: [
        {
          name: "Policy-OK Refunds",
          type: "bar",
          barMaxWidth: 28,
          data: refundedVals,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#38BDF8" },
              { offset: 1, color: "rgba(56,189,248,0.20)" },
            ]),
            borderRadius: [6, 6, 0, 0],
          },
        },
        {
          name: "Leaked INR",
          type: "bar",
          barMaxWidth: 28,
          data: leakedVals,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#F43F5E" },
              { offset: 1, color: "rgba(244,63,94,0.24)" },
            ]),
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    }
  }, [valid])

  const routingOption = React.useMemo<echarts.EChartsCoreOption | null>(() => {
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
    const rows = Array.from(stats.entries()).sort(
      (a, b) => b[1].calls - a[1].calls
    )
    if (rows.length === 0) return null

    const names = rows.map(([m]) => m.replace(/-1214-ultrafast$/, "-uf"))
    const fullNames = rows.map(([m]) => m)
    const callCounts = rows.map(([, s]) => s.calls)
    const avgMs = rows.map(([, s]) => Math.round(s.totalMs / s.calls))

    return {
      animationDuration: 420,
      animationEasing: "cubicOut",
      grid: { left: 50, right: 52, top: 20, bottom: 46 },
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
          shadowStyle: { color: "rgba(163, 161, 156, 0.07)" },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (list.length === 0) return ""
          const first = list[0] as {
            dataIndex?: unknown
            axisValueLabel?: unknown
          }
          const idx = Number(first.dataIndex ?? 0)
          const label = fullNames[idx] ?? String(first.axisValueLabel ?? "")
          const body = list
            .map((raw) => {
              const item = raw as { seriesName?: unknown; value?: unknown }
              const seriesName = String(item.seriesName ?? "")
              const isMs = seriesName === "Avg Latency"
              return tooltipRow({
                indicatorHtml: tooltipIndicatorHtml(isMs ? "avgms" : "calls", 1),
                labelText: seriesName,
                valueText: isMs
                  ? `${Number(item.value ?? 0)} ms`
                  : `${Number(item.value ?? 0)} call${pluralSuffix(Number(item.value ?? 0))}`,
                dimmed: "",
              })
            })
            .join("")
          return tooltipShell({
            label,
            body,
            roundness: "lg",
            variant: "frosted-glass",
          })
        },
      },
      xAxis: {
        type: "category",
        data: names,
        axisLine: { lineStyle: { color: "rgba(255,255,255,0.09)" } },
        axisTick: { show: false },
        axisLabel: {
          color: "#C5C4BF",
          fontSize: 11,
          interval: 0,
          rotate: 30,
          formatter: (value: string) =>
            value.length > 18 ? `${value.slice(0, 17)}…` : value,
        },
      },
      yAxis: [
        {
          type: "value",
          name: "calls",
          nameTextStyle: { color: "#82807A", fontSize: 10 },
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.055)" } },
          axisLabel: { color: "#82807A", fontSize: 11 },
        },
        {
          type: "value",
          name: "ms",
          nameTextStyle: { color: "#82807A", fontSize: 10 },
          splitLine: { show: false },
          axisLabel: { color: "#A3A19C", fontSize: 11 },
        },
      ],
      series: [
        {
          name: "Agent Calls",
          type: "bar",
          yAxisIndex: 0,
          barMaxWidth: 46,
          data: callCounts,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#FF6B2C" },
              { offset: 1, color: "rgba(255,107,44,0.20)" },
            ]),
            borderRadius: [6, 6, 0, 0],
          },
        },
        {
          name: "Avg Latency",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 46,
          data: avgMs,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#A3A19C" },
              { offset: 1, color: "rgba(163,161,156,0.22)" },
            ]),
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    }
  }, [results])

  const personaReady = personaOption !== null
  const routingReady = routingOption !== null
  useEChart(personaRef, personaOption, personaReady)
  useEChart(routingRef, routingOption, routingReady)

  if (results.length === 0) return null

  return (
    <div
      className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8"
      style={
        {
          "--color-refunded-0": "#38BDF8",
          "--color-leaked-0": "#F43F5E",
          "--color-calls-0": "#FF6B2C",
          "--color-avgms-0": "#A3A19C",
        } as React.CSSProperties
      }
    >
      <div className="interfere-shell">
        <article className="interfere-panel flex h-full flex-col p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-heading text-base font-medium text-white">
                Refunds vs Policy Leaks by Persona
              </h3>
              <p className="text-xs text-muted-foreground">
                Executed INR within policy (excludes leaked) vs excess leaked
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#38BDF8]" />
                Policy-OK
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#F43F5E]" />
                Leaked
              </span>
            </div>
          </div>
          <div className="relative h-[280px] w-full">
            {personaReady ? (
              <div
                ref={personaRef}
                data-chart="persona-refunds"
                role="img"
                aria-label="Bar chart of policy-OK refunds and leaked INR by diner persona"
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/[0.1] text-xs text-muted-foreground">
                No valid non-error results yet
              </div>
            )}
          </div>
        </article>
      </div>

      <div className="interfere-shell">
        <article className="interfere-panel flex h-full flex-col p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-heading text-base font-medium text-white">
                Nexus Routed Calls &amp; Avg Latency
              </h3>
              <p className="text-xs text-muted-foreground">
                Grouped by{" "}
                <code className="font-mono text-primary">
                  x-firerouter-served-model
                </code>
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#FF6B2C]" />
                Calls
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#A3A19C]" />
                Avg ms
              </span>
            </div>
          </div>
          <div className="relative h-[280px] w-full">
            {routingReady ? (
              <div
                ref={routingRef}
                data-chart="nexus-routing"
                role="img"
                aria-label="Bar chart of Nexus routed agent calls and average latency by served model"
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/[0.1] text-xs text-muted-foreground">
                No routed agent calls recorded yet
              </div>
            )}
          </div>

          {routingLegend.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.08] pt-4 font-mono text-[11px] tabular-nums">
              {routingLegend.map((seg) => (
                <span
                  key={seg.model}
                  className="inline-flex min-w-0 max-w-full items-center gap-2 text-muted-foreground"
                >
                  <span
                    className={`size-2 shrink-0 rounded-full ${seg.colorClass}`}
                  />
                  <span
                    className="truncate text-[#EFEEEC]"
                    title={seg.model}
                  >
                    {seg.model}
                  </span>
                  <span className="shrink-0">
                    {seg.count} ({seg.pctLabel})
                  </span>
                </span>
              ))}
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
