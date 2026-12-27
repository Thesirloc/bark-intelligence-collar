import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const homeBase = "http://localhost:8080";

export default defineConfig({
  root: "web",
  plugins: [react()],
  build: { outDir: "../dist/web", emptyOutDir: true },
  server: { host: true, proxy: { "/api": homeBase } },
});
