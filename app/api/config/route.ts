import { NextResponse } from "next/server"
import { isDemoCodeRequired } from "@/lib/rate-limit"

export const runtime = "nodejs"

export async function GET() {
  return NextResponse.json(
    {
      demoCodeRequired: isDemoCodeRequired(),
      maxLiveBatch: 20,
    },
    { headers: { "Cache-Control": "no-store" } }
  )
}
