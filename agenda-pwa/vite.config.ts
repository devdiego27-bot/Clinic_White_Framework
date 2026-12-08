import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  const base =
    env.VITE_APP_BASE ||
    (mode === "production" ? "/agenda-app/" : "/");

  return {
    base,

    plugins: [
      react(),
    ],

    server: {
      host: "0.0.0.0",
      port: 5176,

      proxy: {
        "/api": {
          target: "http://127.0.0.1:3334",
          changeOrigin: true,
        },
      },
    },
  };
});
