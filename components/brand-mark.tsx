import * as React from "react"
import { cn } from "@/lib/utils"

export interface BrandMarkProps {
  className?: string
  size?: number
  /** Renders the geometric emblem inside a subtle obsidian charcoal tile. */
  boxed?: boolean
  /** Accessible label when rendered without adjacent text. */
  label?: string
}

/** Symmetric architectural shield centered in a 40x40 grid. */
const SHIELD_PATH =
  "M20 7.75L9.75 11.85V19.6C9.75 25.35 14.1 29.85 20 32.35C25.9 29.85 30.25 25.35 30.25 19.6V11.85L20 7.75Z"

/**
 * Bespoke geometric emblem for Refund Raid.
 * Symmetric ledger shield split by an ember breach diagonal.
 */
export function BrandMark({
  className,
  size = 32,
  boxed = true,
  label,
}: BrandMarkProps) {
  const rawId = React.useId()
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "")
  const leftMaskId = `rr-left-${safeId}`
  const rightClipId = `rr-right-${safeId}`

  const ariaProps = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const }

  const markGeometry = (
    <g>
      <defs>
        <mask id={leftMaskId}>
          {/* Upper-left region above the diagonal slash channel, with ledger line knockouts */}
          <polygon points="0,0 32.5,0 13.5,40 0,40" fill="white" />
          <rect x="13.25" y="15.1" width="6.9" height="1.9" rx="0.95" fill="black" />
          <rect x="13.25" y="18.95" width="4.5" height="1.9" rx="0.95" fill="black" />
        </mask>
        <clipPath id={rightClipId}>
          {/* Lower-right region below the diagonal slash channel */}
          <polygon points="35.6,0 40,0 40,40 16.6,40" />
        </clipPath>
      </defs>
      <path d={SHIELD_PATH} fill="#F4F5F7" mask={`url(#${leftMaskId})`} />
      <path d={SHIELD_PATH} fill="#FF6B2C" clipPath={`url(#${rightClipId})`} />
    </g>
  )

  if (!boxed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="7 5.5 26 29"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn("shrink-0", className)}
        {...ariaProps}
      >
        {markGeometry}
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      {...ariaProps}
    >
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="10.25"
        fill="#141821"
        stroke="rgba(255, 255, 255, 0.1)"
        strokeWidth="1.25"
      />
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="9"
        stroke="rgba(255, 107, 44, 0.14)"
        strokeWidth="0.75"
      />
      {markGeometry}
    </svg>
  )
}
