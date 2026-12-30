import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/test-results/**", "**/playwright-report/**", "packages/rules/**"] },
  ...tseslint.configs.recommended,
  { files: ["apps/web/**/*.tsx", "apps/web/**/*.ts"], ...hooks.configs.flat.recommended },
);
