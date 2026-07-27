import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Supabase out of webpack vendor chunks (avoids corrupted hot-reload
  // caches). Do NOT externalize Radix or other React hook libraries — Node
  // require() then uses a different React instance than the client bundle and
  // SSR blows up with "Cannot read properties of null (reading 'useRef')".
  serverExternalPackages: ["@supabase/supabase-js", "@supabase/ssr"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
