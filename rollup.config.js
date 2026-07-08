import typescript from "@rollup/plugin-typescript";
import resolve from "@rollup/plugin-node-resolve";
import dts from "rollup-plugin-dts";

export default [
  // --- ESM + UMD bundles ---
  {
    input: "src/index.ts",
    output: [
      {
        file: "dist/gesture-sdk.esm.js",
        format: "esm",
        sourcemap: true,
      },
      {
        file: "dist/gesture-sdk.umd.js",
        format: "umd",
        name: "GestureSDK",
        sourcemap: true,
        // UMD exports everything as `window.GestureSDK.*`
        // e.g. `new GestureSDK.GestureSDK()` or `GestureSDK.isOpenPalm()`
      },
    ],
    plugins: [
      resolve(),
      typescript({
        tsconfig: "./tsconfig.json",
        declaration: false,         // dts plugin handles declarations separately
        declarationDir: undefined,
      }),
    ],
  },

  // --- Bundled type declarations ---
  {
    input: "dist/index.d.ts",      // reads from tsc output
    output: {
      file: "dist/gesture-sdk.d.ts",
      format: "esm",
    },
    plugins: [dts()],
  },
];
