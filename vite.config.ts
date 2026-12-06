import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // N'ignorer que la sortie Rust : `resources/apps.json` est importé par le
    // mock, il doit donc déclencher un HMR quand on l'édite.
    watch: { ignored: ["**/src-tauri/target/**"] },
  },
  build: { target: "chrome105" },
});
