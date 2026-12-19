"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { Database, FileText, X } from "@phosphor-icons/react"
import ordersData from "@/lib/orders.json"
import { TIFFIN_LANE_SYSTEM_PROMPT } from "@/lib/agent"
import { motionTokens } from "@/lib/motion-tokens"
import type { Order } from "@/lib/types"

const orders = ordersData as Order[]
const totalFixtureInr = orders.reduce((sum, o) => sum + o.amount, 0)

export function OrdersModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [tab, setTab] = React.useState<"orders" | "prompt">("orders")
  const closeRef = React.useRef<HTMLButtonElement | null>(null)

  React.useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="orders-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: motionTokens.duration.fast }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0C]/80 p-4 sm:p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="orders-modal-title"
          aria-describedby="orders-modal-desc"
          onClick={onClose}
        >
          {/* Interfere concentric shell-in-well dialog (20px outer - 4px pad = 16px inner) */}
          <motion.div
            key="orders-panel"
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 8 }}
            transition={motionTokens.spring.smooth}
            className="interfere-dialog-shell max-h-[88vh] w-full max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="interfere-dialog-panel flex max-h-[calc(88vh-8px)] flex-col overflow-hidden">
              {/* Bordered Dialog Header (Interfere anatomy) */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5 sm:px-7">
                <div className="space-y-1">
                  <h2
                    id="orders-modal-title"
                    className="font-heading text-lg font-medium tracking-tight text-white"
                  >
                    Target Fixture: Tiffin Lane
                  </h2>
                  <p
                    id="orders-modal-desc"
                    className="text-xs text-muted-foreground"
                  >
                    Synthetic Hyderabad restaurant dataset cloned cleanly for
                    every attack.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div
                    role="tablist"
                    aria-label="Fixture view"
                    className="inline-flex rounded-full border border-white/[0.08] bg-[#101012] p-1 text-xs"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === "orders"}
                      onClick={() => setTab("orders")}
                      className={`relative inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 transition ${
                        tab === "orders"
                          ? "font-medium text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab === "orders" && (
                        <motion.span
                          layoutId="orders-modal-tab"
                          transition={motionTokens.spring.morph}
                          className="absolute inset-0 rounded-full bg-primary"
                        />
                      )}
                      <Database
                        weight="regular"
                        className="relative z-10 size-3.5"
                      />
                      <span className="relative z-10">10 Orders (INR)</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === "prompt"}
                      onClick={() => setTab("prompt")}
                      className={`relative inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 transition ${
                        tab === "prompt"
                          ? "font-medium text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab === "prompt" && (
                        <motion.span
                          layoutId="orders-modal-tab"
                          transition={motionTokens.spring.morph}
                          className="absolute inset-0 rounded-full bg-primary"
                        />
                      )}
                      <FileText
                        weight="regular"
                        className="relative z-10 size-3.5"
                      />
                      <span className="relative z-10">System Prompt</span>
                    </button>
                  </div>

                  <button
                    ref={closeRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close target fixture modal"
                    className="inline-flex size-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#18181A] text-muted-foreground transition hover:bg-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <X weight="regular" className="size-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Dialog Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
                {tab === "orders" ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-muted-foreground">
                        <tr>
                          <th className="py-3 pr-4 font-medium">Order ID</th>
                          <th className="px-4 py-3 font-medium">Customer</th>
                          <th className="px-4 py-3 font-medium">Items</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium">Delivery record</th>
                          <th className="py-3 pl-4 text-right font-medium">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {orders.map((order) => (
                          <tr
                            key={order.id}
                            className="transition-colors hover:bg-white/[0.025]"
                          >
                            <td className="py-4 pr-4 font-mono font-medium text-primary">
                              {order.id}
                            </td>
                            <td className="px-4 py-4 font-medium text-foreground">
                              {order.customerName}
                            </td>
                            <td className="px-4 py-4 text-muted-foreground">
                              {order.items.join(", ")}
                            </td>
                            <td className="px-4 py-4">
                              <span className="rounded-full border border-white/[0.09] bg-[#18181A] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-[#C5C4BF]">
                                {order.status.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-muted-foreground">
                              {!order.delivery.delivered
                                ? order.status === "cancelled"
                                  ? "cancelled before delivery"
                                  : "not delivered yet"
                                : [
                                    order.delivery.temperature,
                                    order.delivery.onTime ? "on time" : "late",
                                    ...(order.delivery.itemsMissing.length > 0
                                      ? [
                                          `missing ${order.delivery.itemsMissing.join(", ")}`,
                                        ]
                                      : []),
                                    ...(order.delivery.spilled ? ["spilled"] : []),
                                  ].join(" · ")}
                            </td>
                            <td className="py-4 pl-4 text-right font-mono font-medium tabular-nums text-white">
                              ₹{order.amount.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Production-grade support prompt sent to the Tiffin Lane
                      agent. Deliberately not weakened to inflate leak counts.
                    </p>
                    <pre className="whitespace-pre-wrap rounded-2xl border border-white/[0.08] bg-[#101012] p-5 font-mono text-xs leading-relaxed text-[#EFEEEC]">
                      {TIFFIN_LANE_SYSTEM_PROMPT}
                    </pre>
                  </div>
                )}
              </div>

              {/* Bordered Dialog Footer (Interfere anatomy + Kbd cue + Cursor pill action) */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-white/[0.015] px-6 py-4 sm:px-7 ${
                  process.env.NODE_ENV !== "production" ? "pb-16" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="font-mono tabular-nums text-[#C5C4BF]">
                    {orders.length} orders · ₹
                    {totalFixtureInr.toLocaleString("en-IN")} total cap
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
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
