import path from "node:path";
import type { NextConfig } from "next";

// The site is served from https://aluinn.github.io/orion-philosophy, so every page,
// font, script, tokenizer and model file lives under this path.
const BASE_PATH = "/orion-philosophy";

const nextConfig: NextConfig = {
  output: "export", // plain HTML/CSS/JS in ./out, no server needed (GitHub Pages)
  basePath: BASE_PATH,
  trailingSlash: true, // /orion-philosophy/ -> index.html, which GitHub Pages serves directly
  images: { unoptimized: true }, // image optimisation needs a server
  env: { NEXT_PUBLIC_BASE_PATH: BASE_PATH }, // for fetch() calls to files in /public
  turbopack: {
    // The repo root, so the site can import the shared ../philosophers.json
    root: path.resolve(process.cwd(), ".."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
