import { SupabaseClient } from "@supabase/supabase-js";

// Quote requests and contact messages, stored in the private "inquiries" bucket:
//   <id>.json  the submission, written once and never changed
//   <id>.done  empty marker: the team has contacted this buyer
// The list comes from storage.list(), which is always current, so storage CDN
// caching of overwritten files cannot hide or lose anything.

const BUCKET = "inquiries";

export type InquirySource = "product-quote" | "quote-modal" | "contact";

export interface Inquiry {
  id: string;
  source: InquirySource;
  createdAt: string;
  name: string;
  brand: string;
  email: string;
  phone: string;
  subject: string;
  category: string;
  productTitle: string;
  productUrl: string;
  quantity: string;
  colorCode: string;
  size: string;
  customizations: string[];
  message: string;
  done: boolean;
}

export const INQUIRY_ID = /^[0-9]{10,}-[a-z0-9]{6,12}$/;

async function ensureBucket(supabase: SupabaseClient) {
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (!data) await supabase.storage.createBucket(BUCKET, { public: false });
}

export async function saveInquiry(
  supabase: SupabaseClient,
  inquiry: Omit<Inquiry, "id" | "createdAt" | "done">
): Promise<string> {
  await ensureBucket(supabase);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
  const record = { ...inquiry, id, createdAt: new Date().toISOString() };
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(`${id}.json`, Buffer.from(JSON.stringify(record, null, 2)), {
      contentType: "application/json",
      upsert: false,
    });
  if (error) throw new Error(`Could not save request: ${error.message}`);
  return id;
}

export async function listInquiries(supabase: SupabaseClient, limit = 300): Promise<Inquiry[]> {
  await ensureBucket(supabase);
  const { data: files, error } = await supabase.storage
    .from(BUCKET)
    .list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
  if (error) throw new Error(`Could not list requests: ${error.message}`);

  const names = new Set((files || []).map((f) => f.name));
  const jsonFiles = (files || [])
    .filter((f) => f.name.endsWith(".json"))
    .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))
    .slice(0, limit);

  const items = await Promise.all(
    jsonFiles.map(async (f) => {
      try {
        const { data } = await supabase.storage.from(BUCKET).download(f.name);
        if (!data) return null;
        const rec = JSON.parse(await data.text());
        const id = f.name.replace(/\.json$/, "");
        return { ...rec, id, done: names.has(`${id}.done`) } as Inquiry;
      } catch {
        return null;
      }
    })
  );
  return items
    .filter((i): i is Inquiry => i !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function setInquiryDone(supabase: SupabaseClient, id: string, done: boolean) {
  if (done) {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(`${id}.done`, Buffer.from("1"), { contentType: "text/plain", upsert: true });
    if (error) throw new Error(error.message);
  } else {
    await supabase.storage.from(BUCKET).remove([`${id}.done`]);
  }
}

export async function deleteInquiry(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.storage.from(BUCKET).remove([`${id}.json`, `${id}.done`]);
  if (error) throw new Error(error.message);
}
