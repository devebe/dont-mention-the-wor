import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Dev server on 5173: an origin the chat back end allows (ALLOWED_ORIGINS).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
  test: { environment: "jsdom", include: ["test/**/*.test.ts?(x)"], setupFiles: ["test/setup.ts"] },
});
