import { SupabaseClient } from "@supabase/supabase-js";

// Catalog library in the Supabase "catalogs" bucket, folder catalog-files/:
//   <id>.pdf      the catalog file
//   <id>.json     its details, written once at publish and never changed
//   <id>.primary  empty marker: this catalog is the website's default download
//
// The list is built from storage.list(), which reads the database directly and
// is always current. Nothing is read-modify-written, so storage CDN caching
// (which can serve an old copy of an overwritten file for ~60s) cannot lose data.

export const CATALOG_BUCKET = "catalogs";
export const CATALOG_FOLDER = "catalog-files";

export interface CatalogEntry {
  id: string;
  path: string; // PDF object path inside the bucket
  fileName: string; // original file name
  displayName: string;
  url: string;
  size: number;
  sizeFormatted: string;
  uploadedAt: string;
  category: string;
  version: string;
  isPrimary: boolean;
}

interface CatalogDetails {
  fileName: string;
  displayName: string;
  category: string;
  version: string;
  uploadedAt: string;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + " " + sizes[i];
}

export const ID_PATTERN = /^[0-9]{10,}-[a-z0-9-]{1,60}$/;

export function pdfPath(id: string) {
  return `${CATALOG_FOLDER}/${id}.pdf`;
}
const detailsPath = (id: string) => `${CATALOG_FOLDER}/${id}.json`;
const markerPath = (id: string) => `${CATALOG_FOLDER}/${id}.primary`;

async function listFolder(supabase: SupabaseClient) {
  const { data, error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .list(CATALOG_FOLDER, { limit: 1000, sortBy: { column: "name", order: "desc" } });
  if (error) throw new Error(`Could not list catalogs: ${error.message}`);
  return data || [];
}

export async function loadCatalogs(supabase: SupabaseClient): Promise<CatalogEntry[]> {
  const files = await listFolder(supabase);
  const names = new Set(files.map((f) => f.name));
  const pdfs = files.filter((f) => f.name.endsWith(".pdf") && names.has(f.name.replace(/\.pdf$/, ".json")));

  const entries = await Promise.all(
    pdfs.map(async (f): Promise<CatalogEntry | null> => {
      const id = f.name.replace(/\.pdf$/, "");
      try {
        const { data } = await supabase.storage.from(CATALOG_BUCKET).download(detailsPath(id));
        if (!data) return null;
        const d = JSON.parse(await data.text()) as CatalogDetails;
        const size = f.metadata?.size || 0;
        const path = pdfPath(id);
        return {
          id,
          path,
          fileName: d.fileName,
          displayName: d.displayName,
          url: supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path).data.publicUrl,
          size,
          sizeFormatted: formatBytes(size),
          uploadedAt: d.uploadedAt,
          category: d.category,
          version: d.version,
          isPrimary: names.has(`${id}.primary`),
        };
      } catch {
        return null;
      }
    })
  );

  const catalogs = entries
    .filter((e): e is CatalogEntry => e !== null)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  // Exactly one default download: the newest marked one, else the newest catalog.
  const primary = catalogs.find((c) => c.isPrimary) || catalogs[0];
  catalogs.forEach((c) => (c.isPrimary = c === primary));
  return catalogs;
}

export async function findUploadedPdf(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.storage
    .from(CATALOG_BUCKET)
    .list(CATALOG_FOLDER, { search: `${id}.pdf` });
  return data?.find((f) => f.name === `${id}.pdf`) || null;
}

export async function writeDetails(supabase: SupabaseClient, id: string, details: CatalogDetails) {
  const { error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .upload(detailsPath(id), Buffer.from(JSON.stringify(details, null, 2)), {
      contentType: "application/json",
      upsert: false,
    });
  if (error) throw new Error(`Could not save catalog details: ${error.message}`);
}

export async function setPrimary(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .upload(markerPath(id), Buffer.from("1"), { contentType: "text/plain", upsert: true });
  if (error) throw new Error(`Could not set website download: ${error.message}`);

  const others = (await listFolder(supabase))
    .filter((f) => f.name.endsWith(".primary") && f.name !== `${id}.primary`)
    .map((f) => `${CATALOG_FOLDER}/${f.name}`);
  if (others.length) await supabase.storage.from(CATALOG_BUCKET).remove(others);
}

export async function deleteCatalog(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .remove([pdfPath(id), detailsPath(id), markerPath(id)]);
  if (error) throw new Error(`Could not delete catalog: ${error.message}`);
}
