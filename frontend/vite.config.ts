import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  if (!env.BACKEND_URL) {
    throw new Error(
      "BACKEND_URL is not set. Create a frontend/.env file with:\n  BACKEND_URL=http://127.0.0.1:8000"
    );
  }

  const backendUrl = env.BACKEND_URL;

  return {
    plugins: [react(), tailwindcss()],

    server: {
      host: true,
      port: 5173,
      allowedHosts: true,

      proxy: {
        "/api": {
          target: backendUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
