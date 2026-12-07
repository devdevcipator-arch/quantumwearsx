import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { loadCatalogs } from "@/lib/catalog-store";

export const dynamic = "force-dynamic";

// Serves the catalog chosen as the website download in the admin panel.
// /api/catalog/download?id=<id> serves a specific published catalog.
export async function GET(req: NextRequest) {
  try {
    const catalogs = await loadCatalogs(getSupabaseAdmin());
    const id = req.nextUrl.searchParams.get("id");
    const chosen = id
      ? catalogs.find((c) => c.id === id)
      : catalogs.find((c) => c.isPrimary) || catalogs[0];
    if (chosen?.url) return NextResponse.redirect(chosen.url, 307);
  } catch (err) {
    console.warn("Catalog download redirect fallback:", err);
  }

  // Fallback to the static catalog bundled in /public
  return NextResponse.redirect(new URL("/catalog/QuantumWearX-Catalog.pdf", req.url), 307);
}
