import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The site calls the chat on its own address (/api/*, ADR 0012). In `npm run dev` this server
// forwards /api to the deployed chat; set CHAT_PROXY_TARGET=http://localhost:8787 for a local one.
const chatTarget = process.env.CHAT_PROXY_TARGET ?? "https://wor-llm-config.raadbijmedezeggenschap.workers.dev";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { "/api": { target: chatTarget, changeOrigin: true } } },
  build: { outDir: "dist", emptyOutDir: true },
  test: { environment: "jsdom", include: ["test/**/*.test.ts?(x)"], setupFiles: ["test/setup.ts"] },
});
