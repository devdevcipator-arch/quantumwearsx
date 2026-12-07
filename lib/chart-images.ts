// Color chart and size chart images for a product.
//
// Each chart is stored in one text field (feature_image_1 = color chart,
// feature_image_2 = size chart). One image is stored as a plain URL, as before;
// two or more are stored as a JSON array of URLs. Reading accepts both, so
// products saved before multi-image support keep working unchanged.

export const MAX_CHART_IMAGES = 4;

export function parseChartImages(value?: string | null): string[] {
  const v = (value || "").trim();
  if (!v) return [];
  if (v.startsWith("[")) {
    try {
      const arr = JSON.parse(v);
      if (Array.isArray(arr)) {
        return arr
          .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
          .slice(0, MAX_CHART_IMAGES);
      }
    } catch {
      // not JSON: fall through and treat as a single URL
    }
  }
  return [v];
}

export function serializeChartImages(urls: string[]): string {
  const clean = urls.filter((u) => u && u.trim()).slice(0, MAX_CHART_IMAGES);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean);
}
