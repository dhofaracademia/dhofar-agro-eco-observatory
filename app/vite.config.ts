import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [react(), tailwindcss(), {
    name: "localized-preview",
    configurePreviewServer(server) {
      // Vite otherwise falls back to the English root shell on every deep link.
      const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split("?")[0] || "";
        const locale = /^\/(ar|en)(?:\/|$)/.exec(path)?.[1];
        if (locale) {
          const home = path === "/" + locale || path === "/" + locale + "/";
          const rule = config.rewrites.find((r: {source:string}) => r.source === "/" + locale + (home ? "" : "/:path*"));
          if (rule) req.url = rule.destination;
        }
        next();
      });
    },
  }],
});
