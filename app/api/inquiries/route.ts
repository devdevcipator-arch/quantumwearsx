import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { InquirySource, saveInquiry } from "@/lib/inquiry-store";

export const dynamic = "force-dynamic";

const SOURCES: InquirySource[] = ["product-quote", "quote-modal", "contact"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Best-effort throttle per server instance: at most 5 submissions per IP per 10 minutes.
const recent = new Map<string, number[]>();
function throttled(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const hits = (recent.get(ip) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > 5;
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

// Public: buyers submit quote requests and contact messages here.
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }

  // Honeypot: real visitors never see or fill this field.
  if (str(body.website, 200)) return NextResponse.json({ success: true });

  const email = str(body.email, 200);
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { success: false, error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (throttled(ip)) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Please try again in a few minutes or message us on WhatsApp." },
      { status: 429 }
    );
  }

  const source = SOURCES.includes(body.source) ? (body.source as InquirySource) : "contact";
  const customizations = Array.isArray(body.customizations)
    ? body.customizations.map((c: unknown) => str(c, 80)).filter(Boolean).slice(0, 20)
    : [];

  try {
    await saveInquiry(getSupabaseAdmin(), {
      source,
      name: str(body.name, 120),
      brand: str(body.brand, 120),
      email,
      phone: str(body.phone, 60),
      subject: str(body.subject, 200),
      category: str(body.category, 120),
      productTitle: str(body.productTitle, 200),
      productUrl: str(body.productUrl, 300),
      quantity: str(body.quantity, 100),
      colorCode: str(body.colorCode, 300),
      size: str(body.size, 300),
      customizations,
      message: str(body.message, 5000),
    });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Inquiry save failed:", err);
    return NextResponse.json(
      { success: false, error: "We could not send your request. Please try again or message us on WhatsApp." },
      { status: 500 }
    );
  }
}
