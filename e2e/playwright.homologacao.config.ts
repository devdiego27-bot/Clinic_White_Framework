import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  webServer: [
    {
      name: "Backend MarcellaERP Homologacao",
      command: "npm run start:homologacao",
      cwd: "../backend",
      url: "http://localhost:3333/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      name: "Frontend MarcellaERP",
      command: "npm run dev",
      cwd: "../frontend",
      url: "http://localhost:5173",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
