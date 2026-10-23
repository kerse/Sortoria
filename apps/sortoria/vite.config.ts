import { defineConfig } from "vite";
import { APP_BASE } from "./src/app/config.js";

export default defineConfig(({ mode }) => ({
  base: APP_BASE,
  build: {
    rollupOptions: {
      input:
        mode === "native"
          ? { app: "index.html" }
          : mode === "native-qa"
            ? { app: "index.html", rendererSpike: "spike.html", debugLevels: "debug.html" }
            : {
                app: "index.html",
                debugLevels: "debug.html",
                gameplay: "gameplay.html",
                navigation: "navigation.html",
                renderer: "renderer.html",
                rendererSpike: "spike.html",
              },
    },
  },
}));
