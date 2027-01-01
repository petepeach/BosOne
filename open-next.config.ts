import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Only /privacy and the "page not found" page are made during the build, and they never change after it.
// Every other page is made for each visit, so there is no store for pages that are made again later.
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
