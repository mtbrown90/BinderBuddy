import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

// Only the pages a logged-out visitor (or a search engine) can see.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/signup", "/login"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
