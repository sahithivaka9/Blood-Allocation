import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Blood Finder India (demo)", short_name: "Blood Finder", description: "Find and reserve blood near you. Demo with sample stock.",
    start_url: "/", display: "standalone", background_color: "#fafaf9", theme_color: "#b91c1c",
    icons: [192, 512].map((size) => ({ src: `/icons/${size}`, sizes: `${size}x${size}`, type: "image/png" })),
  };
}
