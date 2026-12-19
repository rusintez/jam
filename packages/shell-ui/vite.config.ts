import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const swPath = fileURLToPath(new URL("./public/sw.js", import.meta.url));
const buildId = (process.env.SHELL_BUILD_ID ?? Date.now().toString(36)).trim();

const renderServiceWorker = (source: string) =>
  source.replaceAll("__SHELL_BUILD_ID__", buildId);

const shellVersionPlugin = (): Plugin => ({
  name: "shell-version",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const pathname = request.url?.split("?")[0];
      if (pathname === "/version.json") {
        response.setHeader("content-type", "application/json");
        response.setHeader("cache-control", "no-store");
        response.end(JSON.stringify({ version: buildId }));
        return;
      }
      if (pathname === "/sw.js") {
        response.setHeader("content-type", "application/javascript");
        response.setHeader("cache-control", "no-store");
        response.end(renderServiceWorker(readFileSync(swPath, "utf8")));
        return;
      }
      next();
    });
  },
  writeBundle(options) {
    const outDir = options.dir ?? resolve(root, "dist");
    const swOut = resolve(outDir, "sw.js");
    if (existsSync(swOut)) {
      writeFileSync(swOut, renderServiceWorker(readFileSync(swOut, "utf8")));
    }
    writeFileSync(
      resolve(outDir, "version.json"),
      JSON.stringify({ version: buildId }),
    );
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), shellVersionPlugin()],
  resolve: {
    alias: {
      "@": resolve(root, "src"),
    },
  },
  define: {
    SHELL_BUILD_ID_VALUE: JSON.stringify(buildId),
  },
  server: {
    allowedHosts: [".ts.net"],
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8788",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: `${root}index.html`,
        ui: `${root}ui/index.html`,
      },
    },
  },
});
