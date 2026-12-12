import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Dev server on 5173: an origin the chat Worker already allows (ALLOWED_ORIGINS).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
