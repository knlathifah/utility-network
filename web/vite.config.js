import { defineConfig } from "vite";

// base "./" supaya situs jalan di subfolder GitHub Pages (/nama-repo/).
// cssTarget modern: Calcite memakai light-dark() yang tidak boleh "diturunkan".
export default defineConfig({
  base: "./",
  build: { outDir: "dist", target: "es2022", cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"], chunkSizeWarningLimit: 4000 },
});
