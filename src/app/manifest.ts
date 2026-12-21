import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/schoolSettings";

// Lets learners and parents install the app on their phone's home screen
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { schoolName, brandColor } = await getSettings();
  return {
    name: schoolName,
    short_name: "CMS",
    description: "Lessons, tests, marks and fees in one app.",
    start_url: "/sign-in?from=app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: brandColor || "#4f46e5",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
