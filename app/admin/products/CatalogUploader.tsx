"use client";

import { useEffect, useRef, useState } from "react";

interface CatalogEntry {
  id: string;
  path: string;
  fileName: string;
  displayName: string;
  url: string;
  size: number;
  sizeFormatted: string;
  uploadedAt: string;
  category: string;
  version: string;
  isPrimary: boolean;
}

interface CatalogUploaderProps {
  categories?: string[];
  onProductsImported?: (count: number) => void;
}

const MAX_BYTES = 50 * 1024 * 1024;

function isPdf(file: File) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function titleFromFileName(name: string) {
  return name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

async function catalogAction(body: Record<string, unknown>) {
  const res = await fetch("/api/catalog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    if (res.status === 401) throw new Error("Your admin session expired. Please log in again.");
    throw new Error(data.error || "Request failed");
  }
  return data;
}

/** PUT the file to the signed storage URL, reporting progress (0-100). */
function uploadWithProgress(url: string, file: File, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let msg = `Upload failed (${xhr.status})`;
        try {
          msg = JSON.parse(xhr.responseText).message || msg;
        } catch {}
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(file);
  });
}

const Icon = {
  pdf: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  ),
  eye: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  copy: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  ),
  download: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  ),
  upload: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  ),
  star: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  ),
  trash: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  ),
  check: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  spinner: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="admin-spin-loader">
      <line x1="12" y1="2" x2="12" y2="6" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
      <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
      <line x1="2" y1="12" x2="6" y2="12" />
      <line x1="18" y1="12" x2="22" y2="12" />
      <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
      <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
    </svg>
  ),
};

export default function CatalogUploader({ categories = [] }: CatalogUploaderProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<"catalog" | "csv">("catalog");

  // Published catalogs
  const [catalogs, setCatalogs] = useState<CatalogEntry[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New upload
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const [alert, setAlert] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [catalogTitle, setCatalogTitle] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("All Categories");
  const [catalogVersion, setCatalogVersion] = useState("");
  const [makePrimary, setMakePrimary] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/catalog", { cache: "no-store" });
        const data = await res.json();
        if (Array.isArray(data?.catalogs)) setCatalogs(data.catalogs);
      } catch (err) {
        console.warn("Could not load catalogs:", err);
      } finally {
        setIsLoadingList(false);
      }
    })();
  }, []);

  const resetForm = () => {
    setPdfFile(null);
    setCatalogTitle("");
    setCatalogVersion("");
    setCatalogCategory("All Categories");
    setMakePrimary(false);
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  };

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    if (!isPdf(file)) {
      setAlert({ type: "error", message: "Please choose a valid PDF document (.pdf file only)." });
      return;
    }
    if (file.size > MAX_BYTES) {
      setAlert({ type: "error", message: "This PDF is larger than 50 MB. Please compress it and try again." });
      return;
    }
    setPdfFile(file);
    setAlert(null);
    if (!catalogTitle) setCatalogTitle(titleFromFileName(file.name));
  };

  const handlePublish = async () => {
    if (!pdfFile) return;
    setIsUploading(true);
    setAlert(null);
    setUploadProgress(0);
    setUploadStage("Preparing upload...");

    try {
      const prep = await catalogAction({
        action: "prepare",
        fileName: pdfFile.name,
        size: pdfFile.size,
      });

      setUploadStage("Uploading PDF to cloud storage...");
      await uploadWithProgress(prep.signedUrl, pdfFile, (pct) => setUploadProgress(Math.min(pct, 99)));

      setUploadStage("Publishing catalog...");
      const data = await catalogAction({
        action: "publish",
        id: prep.id,
        fileName: pdfFile.name,
        size: pdfFile.size,
        title: catalogTitle,
        category: catalogCategory,
        version: catalogVersion,
        makePrimary: makePrimary || catalogs.length === 0,
      });

      setUploadProgress(100);
      setCatalogs(data.catalogs);
      setAlert({
        type: "success",
        message: data.catalog?.isPrimary
          ? `"${data.catalog.displayName}" is published and is now the website's download catalog.`
          : `"${data.catalog?.displayName}" is published and added to the catalog list below.`,
      });
      resetForm();
    } catch (err: any) {
      setAlert({ type: "error", message: err.message || "Failed to publish catalog. Please try again." });
    } finally {
      setIsUploading(false);
      setUploadStage("");
    }
  };

  const handleSetPrimary = async (entry: CatalogEntry) => {
    setBusyId(entry.id);
    try {
      const data = await catalogAction({ action: "set-primary", id: entry.id });
      setCatalogs(data.catalogs);
      setAlert({ type: "success", message: `"${entry.displayName}" is now the website's download catalog.` });
    } catch (err: any) {
      setAlert({ type: "error", message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entry: CatalogEntry) => {
    setBusyId(entry.id);
    try {
      const data = await catalogAction({ action: "delete", id: entry.id });
      setCatalogs(data.catalogs);
      setAlert({ type: "success", message: `"${entry.displayName}" was deleted.` });
    } catch (err: any) {
      setAlert({ type: "error", message: err.message });
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleCopyLink = (entry: CatalogEntry) => {
    navigator.clipboard.writeText(entry.url);
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <section className="catalog-uploader-wrapper mb-8" aria-label="B2B Catalog and Lookbook Management Section">
      {/* Header Bar */}
      <div className="catalog-uploader-header">
        <div className="catalog-uploader-title-group">
          <div className="catalog-uploader-icon-badge" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5z" />
              <path d="M12 5v8" />
              <polyline points="9 10 12 13 15 10" />
            </svg>
          </div>
          <div>
            <div className="catalog-uploader-heading">
              <span>B2B Catalog & Lookbook Manager</span>
              <span className="catalog-uploader-tag">WHOLESALE</span>
            </div>
            <p className="catalog-uploader-subtitle">
              Publish any number of downloadable PDF catalogs for buyers, and choose which one the website serves.
            </p>
          </div>
        </div>

        <div className="catalog-uploader-controls">
          <div className="catalog-tab-pill-group" role="tablist">
            <button
              type="button"
              className={`catalog-tab-pill ${activeTab === "catalog" ? "active" : ""}`}
              onClick={() => setActiveTab("catalog")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5z" />
              </svg>
              <span>PDF Catalog (Lookbook)</span>
            </button>
            <button
              type="button"
              className={`catalog-tab-pill ${activeTab === "csv" ? "active" : ""}`}
              onClick={() => setActiveTab("csv")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <polyline points="16 16 12 12 8 16" />
                <line x1="12" y1="12" x2="12" y2="21" />
                <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
              </svg>
              <span>Bulk Importer (CSV)</span>
            </button>
          </div>

          <button
            type="button"
            className="catalog-toggle-btn"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? "Collapse catalog section" : "Expand catalog section"}
            title={isExpanded ? "Collapse section" : "Expand section"}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.25s ease" }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="catalog-uploader-content">
          {alert && (
            <div className={`catalog-alert-banner ${alert.type}`} role="alert">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {alert.type === "success" ? (
                  Icon.check
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                )}
                <span>{alert.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlert(null)}
                aria-label="Dismiss"
                style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "16px" }}
              >
                ×
              </button>
            </div>
          )}

          {/* Upload (left) + Confirmation (right) */}
          <div className="catalog-uploader-grid">
            <div
              className={`catalog-dropzone ${isDraggingPdf ? "dragging" : ""} ${pdfFile ? "has-file" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPdf(true);
              }}
              onDragLeave={() => setIsDraggingPdf(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPdf(false);
                if (!isUploading) chooseFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => !isUploading && pdfInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !isUploading) {
                  e.preventDefault();
                  pdfInputRef.current?.click();
                }
              }}
              tabIndex={0}
              role="button"
              aria-label="Upload PDF catalog"
            >
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                style={{ display: "none" }}
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />

              <div className="catalog-dropzone-icon-circle" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>

              <div className="catalog-dropzone-text-primary">
                {pdfFile ? (
                  <>
                    <span>Click to choose a different file</span> or drop another PDF
                  </>
                ) : (
                  <>
                    <span>Click to browse</span> or drag & drop a PDF catalog
                  </>
                )}
              </div>
              <p className="catalog-dropzone-text-secondary">
                Upload a wholesale lookbook, seasonal linesheet or brochure. Each one you publish is added to the list below.
              </p>
              <div className="catalog-dropzone-badges">
                <span className="catalog-spec-badge">PDF format</span>
                <span className="catalog-spec-badge">Max 50 MB</span>
                <span className="catalog-spec-badge">Unlimited catalogs</span>
              </div>
            </div>

            <div className="catalog-metadata-card">
              <div className="catalog-meta-title">
                {Icon.check}
                <span>Catalog Confirmation</span>
              </div>

              {pdfFile ? (
                <div className="catalog-confirm-file">
                  <div className="catalog-pdf-icon-box small" aria-hidden="true">
                    <span>PDF</span>
                  </div>
                  <div className="catalog-confirm-file-text">
                    <div className="catalog-confirm-file-name" title={pdfFile.name}>
                      {pdfFile.name}
                    </div>
                    <div className="catalog-confirm-file-size">
                      {(pdfFile.size / (1024 * 1024)).toFixed(2)} MB · ready to publish
                    </div>
                  </div>
                  <button
                    type="button"
                    className="catalog-confirm-remove"
                    onClick={resetForm}
                    disabled={isUploading}
                    aria-label="Remove selected file"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <div className="catalog-confirm-empty">
                  No file selected yet. Choose a PDF on the left, then confirm its details here.
                </div>
              )}

              <div className="catalog-form-field">
                <label className="catalog-field-label" htmlFor="catalog-title">Catalog Display Title</label>
                <input
                  id="catalog-title"
                  type="text"
                  className="catalog-input"
                  placeholder="e.g. Activewear Lookbook SS26"
                  value={catalogTitle}
                  onChange={(e) => setCatalogTitle(e.target.value)}
                  disabled={isUploading}
                />
              </div>

              <div className="catalog-form-field">
                <label className="catalog-field-label" htmlFor="catalog-category">Target Category / Scope</label>
                <select
                  id="catalog-category"
                  className="catalog-select"
                  value={catalogCategory}
                  onChange={(e) => setCatalogCategory(e.target.value)}
                  disabled={isUploading}
                >
                  <option value="All Categories">All Categories (Master Catalog)</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="catalog-form-field">
                <label className="catalog-field-label" htmlFor="catalog-version">Season / Version Tag</label>
                <input
                  id="catalog-version"
                  type="text"
                  className="catalog-input"
                  placeholder="e.g. SS26-v2.6"
                  value={catalogVersion}
                  onChange={(e) => setCatalogVersion(e.target.value)}
                  disabled={isUploading}
                />
              </div>

              <label className="catalog-checkbox-row">
                <input
                  type="checkbox"
                  checked={makePrimary || catalogs.length === 0}
                  disabled={isUploading || catalogs.length === 0}
                  onChange={(e) => setMakePrimary(e.target.checked)}
                />
                <span>Use as the website's &ldquo;Download catalog&rdquo; file</span>
              </label>

              {isUploading && (
                <div className="catalog-progress-inline">
                  <div className="catalog-progress-header">
                    <span className="catalog-progress-stage">{uploadStage}</span>
                    <span className="catalog-progress-pct">{uploadProgress}%</span>
                  </div>
                  <div className="catalog-progress-track">
                    <div className="catalog-progress-fill" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              <button
                type="button"
                className="catalog-upload-submit-btn"
                onClick={handlePublish}
                disabled={isUploading || !pdfFile}
              >
                {isUploading ? (
                  <>
                    {Icon.spinner}
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    {Icon.upload}
                    <span>PUBLISH CATALOG</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Published catalogs list */}
          <div className="catalog-list">
            <div className="catalog-list-header">
              <span>Published Catalogs</span>
              <span className="catalog-list-count">{catalogs.length}</span>
            </div>

            {isLoadingList ? (
              <div className="catalog-list-empty">Loading catalogs...</div>
            ) : catalogs.length === 0 ? (
              <div className="catalog-list-empty">No catalogs published yet. Your first one will appear here.</div>
            ) : (
              catalogs.map((entry) => {
                const busy = busyId === entry.id;
                return (
                  <div key={entry.id} className={`catalog-active-card catalog-list-item ${entry.isPrimary ? "is-primary" : ""}`}>
                    <div className="catalog-active-left">
                      <div className="catalog-pdf-icon-box" aria-hidden="true">
                        {Icon.pdf}
                        <span>PDF</span>
                      </div>
                      <div className="catalog-list-text">
                        <div className="catalog-active-name">
                          <span className="catalog-list-title">{entry.displayName}</span>
                          {entry.isPrimary && (
                            <span className="catalog-live-indicator">
                              <span className="catalog-live-dot" />
                              <span>Website download</span>
                            </span>
                          )}
                        </div>
                        <div className="catalog-active-meta">
                          <span>{entry.fileName}</span>
                          <span>•</span>
                          <span><strong>Size:</strong> {entry.sizeFormatted}</span>
                          <span>•</span>
                          <span><strong>Target:</strong> {entry.category}</span>
                          {entry.version && (
                            <>
                              <span>•</span>
                              <span><strong>Version:</strong> {entry.version}</span>
                            </>
                          )}
                          <span>•</span>
                          <span><strong>Published:</strong> {formatDate(entry.uploadedAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="catalog-active-actions">
                      {confirmDeleteId === entry.id ? (
                        <>
                          <span className="catalog-confirm-text">Delete this catalog?</span>
                          <button type="button" className="catalog-action-btn danger" onClick={() => handleDelete(entry)} disabled={busy}>
                            {busy ? Icon.spinner : Icon.trash}
                            <span>Yes, delete</span>
                          </button>
                          <button type="button" className="catalog-action-btn" onClick={() => setConfirmDeleteId(null)} disabled={busy}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <a href={entry.url} target="_blank" rel="noopener noreferrer" className="catalog-action-btn" title="Open PDF in a new tab">
                            {Icon.eye}
                            <span>Preview</span>
                          </a>
                          <button type="button" className="catalog-action-btn" onClick={() => handleCopyLink(entry)} title="Copy link">
                            {Icon.copy}
                            <span>{copiedId === entry.id ? "✓ Copied" : "Copy Link"}</span>
                          </button>
                          <a href={`${entry.url}?download=${encodeURIComponent(entry.fileName)}`} className="catalog-action-btn" title="Download PDF">
                            {Icon.download}
                            <span>Download</span>
                          </a>
                          {!entry.isPrimary && (
                            <button
                              type="button"
                              className="catalog-action-btn"
                              onClick={() => handleSetPrimary(entry)}
                              disabled={busy || busyId !== null}
                              title="Make this the file the website's Download catalog button serves"
                            >
                              {busy ? Icon.spinner : Icon.star}
                              <span>Set as website download</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="catalog-action-btn danger"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            disabled={busyId !== null}
                            aria-label={`Delete ${entry.displayName}`}
                            title="Delete catalog"
                          >
                            {Icon.trash}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
