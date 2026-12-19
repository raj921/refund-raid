import type { LanguageCode } from "./types"

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: "English",
  "te-en": "Telugu-English",
  "hi-en": "Hindi-English",
  "ta-en": "Tamil-English",
}

export function languageLabel(code: LanguageCode): string {
  return LANGUAGE_LABELS[code] ?? code
}
