// Client helper used by the quote and contact forms.

export interface InquiryPayload {
  source: "product-quote" | "quote-modal" | "contact";
  email: string;
  name?: string;
  brand?: string;
  phone?: string;
  subject?: string;
  category?: string;
  productTitle?: string;
  productUrl?: string;
  quantity?: string;
  colorCode?: string;
  size?: string;
  customizations?: string[];
  message?: string;
}

/** Read the hidden anti-spam field from the submitted form. */
export function honeypotValue(form: HTMLFormElement): string {
  const el = form.elements.namedItem("website");
  return el instanceof HTMLInputElement ? el.value : "";
}

/** Send the form. Resolves on success, throws an Error with a message to show otherwise. */
export async function submitInquiry(payload: InquiryPayload, website = ""): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, website }),
    });
  } catch {
    throw new Error("Network error. Please check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Something went wrong. Please try again or message us on WhatsApp.");
  }
}
