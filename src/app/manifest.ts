import type { MetadataRoute } from "next";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/schoolSettings";

// Built per request, not at deploy time: the build must never depend on the
// database (e.g. a migration not yet applied to Turso)
export const dynamic = "force-dynamic";

// Lets learners and parents install the app on their phone's home screen
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { schoolName, brandColor } = await getSettings().catch(() => DEFAULT_SETTINGS);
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
