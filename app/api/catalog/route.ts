import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  CATALOG_BUCKET,
  ID_PATTERN,
  deleteCatalog,
  findUploadedPdf,
  loadCatalogs,
  pdfPath,
  setPrimary,
  writeDetails,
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
      .slice(0, 60)
      .replace(/-+$/g, "") || "catalog"
  );
}

// Public: list published catalogs.
export async function GET() {
  try {
    const catalogs = await loadCatalogs(getSupabaseAdmin());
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
  const id = typeof body.id === "string" ? body.id : "";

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

        const newId = `${Date.now()}-${slugify(fileName)}`;
        const { data, error } = await supabase.storage
          .from(CATALOG_BUCKET)
          .createSignedUploadUrl(pdfPath(newId));
        if (error || !data) throw new Error(error?.message || "Could not start upload");
        return NextResponse.json({ success: true, id: newId, signedUrl: data.signedUrl });
      }

      // 2. After the upload, save the catalog's details.
      case "publish": {
        if (!ID_PATTERN.test(id)) return fail("Invalid catalog id");
        const file = await findUploadedPdf(supabase, id);
        if (!file) return fail("Uploaded file was not found. Please upload again.");

        const fileName = String(body.fileName || `${id}.pdf`).slice(0, 200);
        await writeDetails(supabase, id, {
          fileName,
          displayName:
            String(body.title || "").trim().slice(0, 200) || fileName.replace(/\.pdf$/i, ""),
          category: String(body.category || "All Categories").slice(0, 100),
          version: String(body.version || "").trim().slice(0, 60),
          uploadedAt: new Date().toISOString(),
        });
        if (body.makePrimary) await setPrimary(supabase, id);

        const catalogs = await loadCatalogs(supabase);
        return NextResponse.json({
          success: true,
          catalog: catalogs.find((c) => c.id === id) || null,
          catalogs,
        });
      }

      case "set-primary": {
        if (!ID_PATTERN.test(id)) return fail("Invalid catalog id");
        await setPrimary(supabase, id);
        return NextResponse.json({ success: true, catalogs: await loadCatalogs(supabase) });
      }

      case "delete": {
        if (!ID_PATTERN.test(id)) return fail("Invalid catalog id");
        await deleteCatalog(supabase, id);
        return NextResponse.json({ success: true, catalogs: await loadCatalogs(supabase) });
      }

      default:
        return fail("Unknown action");
    }
  } catch (err: any) {
    console.error("Catalog API error:", err);
    return fail(err.message || "Catalog request failed", 500);
  }
}
