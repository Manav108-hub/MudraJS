import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    "gesture-sdk": "src/index.ts",
  },
  format: ["esm", "iife"],
  globalName: "GestureSDK",
  dts: true,
  sourcemap: true,
  clean: true,
  outExtension({ format }) {
    return {
      js: format === "esm" ? ".esm.js" : ".umd.js",
    };
  },
});
