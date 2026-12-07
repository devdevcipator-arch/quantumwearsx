import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { INQUIRY_ID, deleteInquiry, listInquiries, setInquiryDone } from "@/lib/inquiry-store";

// Admin only: middleware.ts requires an admin session for this route.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const inquiries = await listInquiries(getSupabaseAdmin());
    return NextResponse.json({ success: true, inquiries });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!INQUIRY_ID.test(id)) {
    return NextResponse.json({ success: false, error: "Invalid id" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  try {
    if (body.action === "set-done") {
      await setInquiryDone(supabase, id, Boolean(body.done));
    } else if (body.action === "delete") {
      await deleteInquiry(supabase, id);
    } else {
      return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
