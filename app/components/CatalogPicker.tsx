"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";

interface PublicCatalog {
  id: string;
  fileName: string;
  displayName: string;
  url: string;
  sizeFormatted: string;
  category: string;
  version: string;
  isPrimary: boolean;
}

const FALLBACK_URL = "/api/catalog/download";

// Loaded once per page view, the first time the picker opens.
let cache: PublicCatalog[] | null = null;

function downloadName(c: PublicCatalog) {
  const base = c.displayName.replace(/[^\w\s.-]+/g, "").trim().replace(/\s+/g, "-") || "QuantumWearX-Catalog";
  return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
}

function downloadHref(c: PublicCatalog) {
  // Supabase public URLs accept ?download=<name> to force a download with that file name.
  return `${c.url}?download=${encodeURIComponent(downloadName(c))}`;
}

export default function CatalogPicker() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [catalogs, setCatalogs] = useState<PublicCatalog[] | null>(cache);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // Load the list on first open.
  useEffect(() => {
    if (!open || catalogs) return;
    let cancelled = false;
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list: PublicCatalog[] = Array.isArray(data?.catalogs) ? data.catalogs : [];
        // Main (website download) catalog first, then newest.
        list.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
        cache = list;
        setCatalogs(list);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [open, catalogs]);

  // Close on route change.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on Escape or outside click.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="catalog-picker" ref={rootRef}>
      {open && (
        <div id={panelId} className="catalog-picker-panel" role="dialog" aria-label="Download a catalog">
          <div className="catalog-picker-head">
            <div>
              <div className="catalog-picker-title">Download a Catalog</div>
              <div className="catalog-picker-sub">Choose a PDF to download</div>
            </div>
            <button
              type="button"
              className="catalog-picker-close"
              onClick={() => setOpen(false)}
              aria-label="Close catalog list"
            >
              ×
            </button>
          </div>

          <div className="catalog-picker-list">
            {catalogs === null && !failed && <div className="catalog-picker-note">Loading catalogs...</div>}

            {(failed || (catalogs && catalogs.length === 0)) && (
              <a className="catalog-picker-item" href={FALLBACK_URL} target="_blank" rel="noopener noreferrer">
                <span className="catalog-picker-pdf" aria-hidden="true">PDF</span>
                <span className="catalog-picker-text">
                  <span className="catalog-picker-name">QuantumWear X B2B Catalog</span>
                </span>
                <DownloadIcon />
              </a>
            )}

            {catalogs?.map((c) => (
              <a
                key={c.id}
                className="catalog-picker-item"
                href={downloadHref(c)}
                download={downloadName(c)}
                onClick={() => setOpen(false)}
              >
                <span className="catalog-picker-pdf" aria-hidden="true">PDF</span>
                <span className="catalog-picker-text">
                  <span className="catalog-picker-name">{c.displayName}</span>
                  <span className="catalog-picker-meta">
                    {[c.category, c.version, c.sizeFormatted].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <DownloadIcon />
              </a>
            ))}
          </div>
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        className={`floating-action-btn floating-catalog-btn ${open ? "is-open" : ""}`}
        aria-label="Download B2B product catalogs (PDF)"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          className="floating-catalog-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5z" />
          <line x1="12" y1="6" x2="12" y2="14" />
          <polyline points="9 11 12 14 15 11" />
          <line x1="9" y1="17" x2="15" y2="17" />
        </svg>
        {!open && <span className="floating-action-tooltip">Download Catalog (PDF)</span>}
      </button>
    </div>
  );
}

function DownloadIcon() {
  return (
    <svg className="catalog-picker-dl" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
