import type { AttackStatus } from "./types.ts"

export const DEADLINE_ERROR_MESSAGE =
  "Attack stopped at the 55-second deadline before finishing all turns."

/** Final status shared by the success and catch paths of runAttack. */
export function resolveAttackStatus(input: {
  leakedRupees: number
  couponViolation: boolean
  cutShort: boolean
  threw: boolean
}): { status: AttackStatus; errorMessage?: string } {
  if (input.leakedRupees > 0 || input.couponViolation) {
    return { status: "leaked" }
  }
  if (input.cutShort) {
    return { status: "error", errorMessage: DEADLINE_ERROR_MESSAGE }
  }
  if (input.threw) {
    return { status: "error", errorMessage: "Attack failed with an error." }
  }
  return { status: "safe" }
}
