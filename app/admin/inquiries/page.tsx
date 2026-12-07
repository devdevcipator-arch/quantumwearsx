"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminNav from "../AdminNav";

interface Inquiry {
  id: string;
  source: "product-quote" | "quote-modal" | "contact";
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

const SOURCE_LABEL: Record<Inquiry["source"], string> = {
  "product-quote": "Product quote",
  "quote-modal": "Quote popup",
  contact: "Contact form",
};

type Filter = "new" | "done" | "all";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function whatsappLink(phone: string) {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : "";
}

async function adminAction(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/inquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Your admin session expired. Please log in again.");
  if (!res.ok || !data.success) throw new Error(data.error || "Request failed");
}

export default function AdminInquiriesPage() {
  const [items, setItems] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("new");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/inquiries", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 401) throw new Error("Your admin session expired. Please log in again.");
      if (!res.ok || !data.success) throw new Error(data.error || "Could not load inquiries");
      setItems(data.inquiries);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      new: items.filter((i) => !i.done).length,
      done: items.filter((i) => i.done).length,
      all: items.length,
    }),
    [items]
  );

  const visible = items.filter((i) => (filter === "all" ? true : filter === "done" ? i.done : !i.done));

  const toggleDone = async (item: Inquiry) => {
    setBusyId(item.id);
    setError("");
    try {
      await adminAction({ action: "set-done", id: item.id, done: !item.done });
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: Inquiry) => {
    setBusyId(item.id);
    setError("");
    try {
      await adminAction({ action: "delete", id: item.id });
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="admin-layout-root">
      <header className="admin-global-header" aria-label="Admin Portal Header">
        <div className="admin-header-left">
          <Link href="/" className="admin-header-brand" aria-label="QuantumWearX Home">
            <img src="/images/logo.png" alt="QuantumWearX Logo" className="admin-header-logo-img" />
            <span className="admin-header-brand-title">
              QUANTUMWEAR<span className="logo-x">X</span>
            </span>
          </Link>
          <div className="admin-header-divider" />
          <span className="admin-header-portal-badge">ADMIN PORTAL</span>
        </div>
        <AdminNav active="inquiries" />
      </header>

      <main className="admin-main-content">
        <div className="admin-top-bar">
          <div>
            <h1 className="admin-page-title">Inquiries</h1>
            <p className="admin-page-subtitle">
              Quote requests and messages sent from the website&apos;s forms, newest first.
            </p>
          </div>
          <button type="button" className="catalog-action-btn" onClick={load} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="inq-filters" role="tablist" aria-label="Filter inquiries">
          {(["new", "done", "all"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={`inq-filter ${filter === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f === "new" ? "New" : f === "done" ? "Contacted" : "All"}
              <span className="inq-filter-count">{counts[f]}</span>
            </button>
          ))}
        </div>

        {error && (
          <p className="form-submit-error" role="alert">
            {error}
          </p>
        )}

        {loading && items.length === 0 ? (
          <div className="inq-empty">Loading inquiries...</div>
        ) : visible.length === 0 ? (
          <div className="inq-empty">
            {filter === "new"
              ? "No new inquiries. New quote requests and messages will appear here."
              : filter === "done"
                ? "No inquiries marked as contacted yet."
                : "No inquiries yet."}
          </div>
        ) : (
          <div className="inq-list">
            {visible.map((item) => {
              const busy = busyId === item.id;
              const wa = whatsappLink(item.phone);
              const details: [string, string][] = [
                ["Product", item.productTitle],
                ["Category", item.category],
                ["Quantity", item.quantity],
                ["Color code", item.colorCode],
                ["Size", item.size],
                ["Subject", item.subject],
                ["Customizations", (item.customizations || []).join(", ")],
              ].filter(([, v]) => v) as [string, string][];

              return (
                <article key={item.id} className={`inq-card ${item.done ? "is-done" : ""}`}>
                  <div className="inq-card-head">
                    <div className="inq-card-who">
                      <div className="inq-card-name">
                        {item.name || item.brand || item.email}
                        {item.name && item.brand && <span className="inq-card-brand"> · {item.brand}</span>}
                      </div>
                      <div className="inq-card-meta">
                        <span className={`inq-source ${item.source}`}>{SOURCE_LABEL[item.source] || item.source}</span>
                        <span>{formatDate(item.createdAt)}</span>
                        {item.done && <span className="inq-done-tag">Contacted</span>}
                      </div>
                    </div>
                    <div className="inq-card-actions">
                      {confirmDeleteId === item.id ? (
                        <>
                          <span className="catalog-confirm-text">Delete this inquiry?</span>
                          <button type="button" className="catalog-action-btn danger" onClick={() => remove(item)} disabled={busy}>
                            Yes, delete
                          </button>
                          <button type="button" className="catalog-action-btn" onClick={() => setConfirmDeleteId(null)} disabled={busy}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`catalog-action-btn ${item.done ? "" : "primary"}`}
                            onClick={() => toggleDone(item)}
                            disabled={busy}
                          >
                            {item.done ? "Mark as new" : "Mark contacted"}
                          </button>
                          <button
                            type="button"
                            className="catalog-action-btn danger"
                            onClick={() => setConfirmDeleteId(item.id)}
                            disabled={busy}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="inq-contact-row">
                    <a href={`mailto:${item.email}`} className="inq-contact-link">
                      {item.email}
                    </a>
                    {item.phone && (
                      <a href={`tel:${item.phone.replace(/[^\d+]/g, "")}`} className="inq-contact-link">
                        {item.phone}
                      </a>
                    )}
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="inq-contact-link wa">
                        WhatsApp
                      </a>
                    )}
                    {item.productUrl && (
                      <a href={item.productUrl} target="_blank" rel="noopener noreferrer" className="inq-contact-link">
                        Page sent from
                      </a>
                    )}
                  </div>

                  {details.length > 0 && (
                    <dl className="inq-details">
                      {details.map(([k, v]) => (
                        <div key={k} className="inq-detail">
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {item.message && <p className="inq-message">{item.message}</p>}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
