import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "archive/**",
    ".gitnexus/**",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["lib/policy.ts"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "TemplateLiteral[quasis.0.value.raw=/^Issued /]",
          message:
            "Do not build tool outcome text with template literals; use formatRefundTranscriptText / formatCouponTranscriptText from lib/policy.ts so invalid_amount never renders as Issued NaN.",
        },
        {
          selector:
            "BinaryExpression[operator='in'][right.name=/^(PERSONA_MAP|AGENT_MODELS)$/]",
          message:
            "Do not validate ids with the `in` operator (prototype keys pass); use Object.hasOwn(map, id) and typeof id === 'string'.",
        },
        {
          selector:
            "Literal[value=/latest-20|guard-on-live|escalation-results|scale-100/]",
          message:
            "Pre-delivery-record runs are archived; use only truth-guard-off, truth-guard-on, prompt-rule-20, or mode-comparison.",
        },
      ],
    },
  },
]);

export default eslintConfig;
