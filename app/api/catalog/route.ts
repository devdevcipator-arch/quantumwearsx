import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  CATALOG_BUCKET,
  CATALOG_FOLDER,
  CatalogEntry,
  formatBytes,
  loadCatalogs,
  saveCatalogs,
  sortCatalogs,
} from "@/lib/catalog-store";

export const dynamic = "force-dynamic";

const MAX_BYTES = 50 * 1024 * 1024;

function fail(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status });
}

function slugify(name: string): string {
  return (
    name
      .replace(/\.pdf$/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "catalog"
  );
}

// Public: list published catalogs.
export async function GET() {
  try {
    const catalogs = sortCatalogs(await loadCatalogs(getSupabaseAdmin()));
    return NextResponse.json({
      success: true,
      catalogs,
      currentCatalog: catalogs.find((c) => c.isPrimary) || null,
    });
  } catch (err: any) {
    return fail(err.message || "Could not load catalogs", 500);
  }
}

// Admin only (middleware requires a session for non-GET requests).
// Body: { action: "prepare" | "publish" | "set-primary" | "delete", ... }
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body");
  }

  const supabase = getSupabaseAdmin();

  try {
    switch (body.action) {
      // 1. Hand out a one-time signed URL so the browser uploads the PDF
      //    straight to storage (no serverless body-size limit).
      case "prepare": {
        const fileName = String(body.fileName || "");
        const size = Number(body.size || 0);
        if (!/\.pdf$/i.test(fileName)) return fail("Only PDF documents (.pdf) are supported");
        if (size > MAX_BYTES) return fail("PDF is larger than 50 MB");

        try {
          await supabase.storage.createBucket(CATALOG_BUCKET, { public: true });
        } catch {
          // already exists
        }

        const path = `${CATALOG_FOLDER}/${Date.now()}-${slugify(fileName)}.pdf`;
        const { data, error } = await supabase.storage
          .from(CATALOG_BUCKET)
          .createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message || "Could not start upload");
        return NextResponse.json({ success: true, path: data.path, signedUrl: data.signedUrl });
      }

      // 2. After the upload, record the catalog in the list.
      case "publish": {
        const path = String(body.path || "");
        if (!path.startsWith(`${CATALOG_FOLDER}/`) || path.includes("..")) {
          return fail("Invalid file path");
        }
        const objectName = path.slice(CATALOG_FOLDER.length + 1);
        const { data: found } = await supabase.storage
          .from(CATALOG_BUCKET)
          .list(CATALOG_FOLDER, { search: objectName });
        const file = found?.find((f) => f.name === objectName);
        if (!file) return fail("Uploaded file was not found. Please upload again.");

        const size = file.metadata?.size || Number(body.size) || 0;
        const { data: pub } = supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path);
        const catalogs = await loadCatalogs(supabase);
        if (catalogs.some((c) => c.path === path)) return fail("Catalog already published");

        const makePrimary = Boolean(body.makePrimary) || catalogs.length === 0;
        if (makePrimary) catalogs.forEach((c) => (c.isPrimary = false));

        const entry: CatalogEntry = {
          id: crypto.randomUUID(),
          path,
          fileName: String(body.fileName || objectName),
          displayName: String(body.title || "").trim() || String(body.fileName || "Catalog").replace(/\.pdf$/i, ""),
          url: pub.publicUrl,
          size,
          sizeFormatted: formatBytes(size),
          uploadedAt: new Date().toISOString(),
          category: String(body.category || "All Categories"),
          version: String(body.version || "").trim(),
          isPrimary: makePrimary,
        };
        catalogs.push(entry);
        await saveCatalogs(supabase, catalogs);
        return NextResponse.json({ success: true, catalog: entry, catalogs: sortCatalogs(catalogs) });
      }

      case "set-primary": {
        const catalogs = await loadCatalogs(supabase);
        if (!catalogs.some((c) => c.id === body.id)) return fail("Catalog not found", 404);
        catalogs.forEach((c) => (c.isPrimary = c.id === body.id));
        await saveCatalogs(supabase, catalogs);
        return NextResponse.json({ success: true, catalogs: sortCatalogs(catalogs) });
      }

      case "delete": {
        let catalogs = await loadCatalogs(supabase);
        const target = catalogs.find((c) => c.id === body.id);
        if (!target) return fail("Catalog not found", 404);

        await supabase.storage.from(CATALOG_BUCKET).remove([target.path]);
        catalogs = catalogs.filter((c) => c.id !== target.id);
        // If the website download was removed, the newest remaining one takes over.
        if (target.isPrimary && catalogs.length) {
          sortCatalogs(catalogs)[0].isPrimary = true;
        }
        await saveCatalogs(supabase, catalogs);
        return NextResponse.json({ success: true, catalogs: sortCatalogs(catalogs) });
      }

      default:
        return fail("Unknown action");
    }
  } catch (err: any) {
    console.error("Catalog API error:", err);
    return fail(err.message || "Catalog request failed", 500);
  }
}
