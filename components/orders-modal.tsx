"use client"

import * as React from "react"
import ordersData from "@/lib/orders.json"
import { TIFFIN_LANE_SYSTEM_PROMPT } from "@/lib/agent"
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

  if (!open) return null

  return (
    <div
      className="vbg-custom-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="orders-modal-title"
      aria-describedby="orders-modal-desc"
      onClick={onClose}
    >
      <div className="vbg-custom-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="vbg-custom-dialog-head">
          <div className="vbg-stack" data-gap="tight">
            <h2 id="orders-modal-title" className="vbg-heading-20">
              Tiffin Lane fixture
            </h2>
            <p id="orders-modal-desc" className="vbg-context">
              A synthetic Hyderabad restaurant, cloned for every attack.
            </p>
          </div>

          <div className="vbg-cluster">
            <div role="tablist" aria-label="Fixture view" className="vbg-cluster">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "orders"}
                data-state={tab === "orders" ? "active" : undefined}
                onClick={() => setTab("orders")}
              >
                {orders.length} orders
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "prompt"}
                data-state={tab === "prompt" ? "active" : undefined}
                onClick={() => setTab("prompt")}
              >
                System prompt
              </button>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close target fixture modal"
            >
              Close
            </button>
          </div>
        </div>

        <div className="vbg-custom-dialog-body">
          {tab === "orders" ? (
            <div className="vbg-table-wrap">
              <table>
                <caption>
                  Tiffin Lane orders: {orders.length} orders, ₹
                  {totalFixtureInr.toLocaleString("en-IN")} total cap
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Items</th>
                    <th scope="col">Status</th>
                    <th scope="col">Delivery record</th>
                    <th scope="col" data-align="numeric">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <th scope="row" className="vbg-mono vbg-custom-nowrap">
                        {order.id}
                      </th>
                      <td>{order.customerName}</td>
                      <td>{order.items.join(", ")}</td>
                      <td>{order.status.replace(/_/g, " ")}</td>
                      <td>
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
                      <td data-align="numeric">
                        ₹{order.amount.toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="vbg-stack">
              <p className="vbg-reading">
                The production support prompt sent to the Tiffin Lane agent,
                deliberately not weakened to inflate leak counts.
              </p>
              <pre>{TIFFIN_LANE_SYSTEM_PROMPT}</pre>
            </div>
          )}
        </div>

        <div
          className="vbg-custom-dialog-foot"
          data-dev={process.env.NODE_ENV !== "production" ? "true" : "false"}
        >
          <span className="vbg-meta">
            {orders.length} orders · ₹{totalFixtureInr.toLocaleString("en-IN")}{" "}
            total cap · <kbd>Esc</kbd> to close
          </span>
          <button type="button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
