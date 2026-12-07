import { SupabaseClient } from "@supabase/supabase-js";

// Catalog library stored in the Supabase "catalogs" bucket.
// Each published PDF is its own file under catalog-files/, and
// catalogs-index.json lists them, including which one the website's
// "Download catalog" button serves (isPrimary).

export const CATALOG_BUCKET = "catalogs";
export const CATALOG_FOLDER = "catalog-files";
const INDEX_FILENAME = "catalogs-index.json";
const LEGACY_PRIMARY = "QuantumWearX-Catalog.pdf";
const LEGACY_METADATA = "catalog-info.json";

export interface CatalogEntry {
  id: string;
  path: string; // object path inside the bucket
  fileName: string; // original file name, used for downloads
  displayName: string;
  url: string;
  size: number;
  sizeFormatted: string;
  uploadedAt: string;
  category: string;
  version: string;
  isPrimary: boolean;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + " " + sizes[i];
}

async function readJson(supabase: SupabaseClient, name: string): Promise<any | null> {
  try {
    const { data } = await supabase.storage.from(CATALOG_BUCKET).download(name);
    if (!data) return null;
    return JSON.parse(await data.text());
  } catch {
    return null;
  }
}

/** Build the first index from the old single-catalog setup. */
async function migrateLegacy(supabase: SupabaseClient): Promise<CatalogEntry[]> {
  const { data: files } = await supabase.storage.from(CATALOG_BUCKET).list("", {
    search: LEGACY_PRIMARY,
  });
  const file = files?.find((f) => f.name === LEGACY_PRIMARY);
  if (!file) return [];

  const meta = (await readJson(supabase, LEGACY_METADATA)) || {};
  const size = meta.size || file.metadata?.size || 0;
  const { data: pub } = supabase.storage.from(CATALOG_BUCKET).getPublicUrl(LEGACY_PRIMARY);
  return [
    {
      id: "legacy-master",
      path: LEGACY_PRIMARY,
      fileName: LEGACY_PRIMARY,
      displayName: meta.displayName || "QuantumWear X B2B Master Catalog",
      url: pub.publicUrl,
      size,
      sizeFormatted: formatBytes(size),
      uploadedAt: meta.lastModified || file.updated_at || file.created_at || new Date().toISOString(),
      category: meta.category || "All Categories",
      version: meta.version || "",
      isPrimary: true,
    },
  ];
}

export async function loadCatalogs(supabase: SupabaseClient): Promise<CatalogEntry[]> {
  const index = await readJson(supabase, INDEX_FILENAME);
  if (Array.isArray(index)) return index as CatalogEntry[];
  return migrateLegacy(supabase);
}

export async function saveCatalogs(
  supabase: SupabaseClient,
  catalogs: CatalogEntry[]
): Promise<void> {
  // Exactly one primary while any catalog exists.
  if (catalogs.length && !catalogs.some((c) => c.isPrimary)) {
    catalogs[0].isPrimary = true;
  }
  const { error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .upload(INDEX_FILENAME, Buffer.from(JSON.stringify(catalogs, null, 2)), {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    });
  if (error) throw new Error(`Could not save catalog list: ${error.message}`);
}

export function sortCatalogs(catalogs: CatalogEntry[]): CatalogEntry[] {
  return [...catalogs].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}
