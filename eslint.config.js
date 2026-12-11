import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "coverage/**",
      ".vite/**",
      "supabase/.branches/**",
      "supabase/.temp/**",
      "node_modules/**",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    files: [
      "src/components/ui/**/*.{ts,tsx}",
      "src/contexts/**/*.{ts,tsx}",
      "src/components/contracts/ContractPaymentConfigurator.tsx",
      "src/components/contracts/ContractStatusBadge.tsx",
      "src/components/patient/AnamneseSection.tsx",
    ],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // Cores fixas (hex) só em src/lib/brand/colors.ts. Nas telas, use tokens do tema.
    files: ["src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?(?![0-9a-zA-Z])/]",
          message: "Cor hex no código: use um token do tema (ex.: bg-primary, text-warning) ou src/lib/brand/colors.ts.",
        },
        {
          selector: "TemplateElement[value.raw=/#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?(?![0-9a-zA-Z])/]",
          message: "Cor hex no código: use um token do tema (ex.: bg-primary, text-warning) ou src/lib/brand/colors.ts.",
        },
      ],
    },
  },
);
