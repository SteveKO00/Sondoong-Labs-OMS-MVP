import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mọi trang đều đọc dữ liệu sống từ DB nên không bật Cache Components.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
