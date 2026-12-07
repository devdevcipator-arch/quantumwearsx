import { NextRequest, NextResponse } from "next/server";

// Forwards the admin panel's Supabase requests using the service-role key.
// Only reachable with a valid admin session (see middleware.ts), and only
// for the tables and storage bucket the admin panel manages.

export const dynamic = "force-dynamic";

const ALLOWED = [
  /^rest\/v1\/(products|categories|subcategories)$/,
  /^storage\/v1\/object\/product-images\/products\/[A-Za-z0-9._-]+$/,
];

const FORWARD_REQ_HEADERS = [
  "content-type",
  "accept",
  "prefer",
  "range",
  "accept-profile",
  "content-profile",
  "x-upsert",
  "cache-control",
  "x-client-info",
];

const FORWARD_RES_HEADERS = ["content-type", "content-range", "preference-applied"];

async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const subPath = path.join("/");
  if (!ALLOWED.some((re) => re.test(subPath))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 500 }
    );
  }

  const headers = new Headers();
  for (const name of FORWARD_REQ_HEADERS) {
    const v = req.headers.get(name);
    if (v) headers.set(name, v);
  }
  headers.set("apikey", serviceKey);
  headers.set("authorization", `Bearer ${serviceKey}`);

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const upstream = await fetch(
    `${baseUrl.replace(/\/$/, "")}/${subPath}${req.nextUrl.search}`,
    {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: "no-store",
    }
  );

  const resHeaders = new Headers();
  for (const name of FORWARD_RES_HEADERS) {
    const v = upstream.headers.get(name);
    if (v) resHeaders.set(name, v);
  }
  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as PUT,
  handle as DELETE,
};
