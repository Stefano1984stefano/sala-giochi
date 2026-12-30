import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  base: "/sala-giochi/",
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
