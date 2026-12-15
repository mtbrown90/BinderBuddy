import type { MetadataRoute } from "next";

// What makes the site installable on a phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BinderBuddy",
    short_name: "BinderBuddy",
    description: "Track your Pokémon TCG collection and plan your binder pages.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f1019",
    theme_color: "#0f1019",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
