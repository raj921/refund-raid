import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { cn } from "@/lib/utils"

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
})

export const metadata: Metadata = {
  title: "Refund Raid — Red-Team AI Refund Agents with Fireworks Nexus",
  description:
    "Send a swarm of fake diners at the Tiffin Lane demo support agent, measure exact INR policy leaks per model and persona, and inspect Fireworks Nexus routing in real time.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", geistSans.variable, geistMono.variable)}
    >
      <head>
        <link rel="stylesheet" href="/vercel-brand.css" precedence="vbg" />
      </head>
      <body>{children}</body>
    </html>
  )
}
