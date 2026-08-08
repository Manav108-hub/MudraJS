import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    "mudra": "src/index.ts",
  },
  format: ["esm", "iife"],
  globalName: "Mudra",
  dts: true,
  sourcemap: true,
  clean: true,
  loader: {
    ".mudra": "json",
  },
  outExtension({ format }) {
    return {
      js: format === "esm" ? ".esm.js" : ".umd.js",
    };
  },
});
