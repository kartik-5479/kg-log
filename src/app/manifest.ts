import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "K&G Log",
    short_name: "K&G Log",
    description: "Private 2-Person Hourly Mini-Vlog Journal",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0A0A0C",
    theme_color: "#0A0A0C",
    orientation: "portrait",
    icons: [
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}