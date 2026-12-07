"use client";

import { useRef, useState } from "react";
import { MAX_CHART_IMAGES } from "@/lib/chart-images";

/** An image slot: an existing URL, or a new file with a local preview URL. */
export interface ChartSlot {
  url: string;
  file?: File;
}

interface Props {
  title: string;
  description: string;
  slots: ChartSlot[];
  onChange: (slots: ChartSlot[]) => void;
  disabled?: boolean;
}

export default function ChartImagesSection({ title, description, slots, onChange, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceIndex = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState("");

  const remaining = MAX_CHART_IMAGES - slots.length;

  const addFiles = (fileList: FileList | File[] | null) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setNote("");

    if (replaceIndex.current !== null) {
      const i = replaceIndex.current;
      replaceIndex.current = null;
      const next = [...slots];
      next[i] = { url: URL.createObjectURL(files[0]), file: files[0] };
      onChange(next);
      return;
    }

    const accepted = files.slice(0, remaining);
    if (files.length > remaining) {
      setNote(`Only ${MAX_CHART_IMAGES} images are allowed. ${files.length - accepted.length} were not added.`);
    }
    onChange([...slots, ...accepted.map((f) => ({ url: URL.createObjectURL(f), file: f }))]);
  };

  const openPicker = (index: number | null) => {
    if (disabled) return;
    replaceIndex.current = index;
    if (inputRef.current) {
      inputRef.current.multiple = index === null;
      inputRef.current.value = "";
      inputRef.current.click();
    }
  };

  const remove = (index: number) => onChange(slots.filter((_, i) => i !== index));

  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= slots.length) return;
    const next = [...slots];
    [next[index], next[j]] = [next[j], next[index]];
    onChange(next);
  };

  return (
    <div className="add-product-form-group add-product-charts-section">
      <div className="add-product-charts-header">
        <div>
          <div className="add-product-chart-tag">
            <span className="add-product-chart-dot" />
            <span>{title}</span>
            <span className="chart-slots-count">
              {slots.length}/{MAX_CHART_IMAGES}
            </span>
          </div>
          <p className="chart-slots-desc">{description}</p>
        </div>
        {slots.length > 0 && (
          <button
            type="button"
            className="add-product-chart-remove-btn"
            onClick={() => onChange([])}
            disabled={disabled}
          >
            Remove all
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => addFiles(e.target.files)}
      />

      <div
        className={`chart-slots-grid ${dragging ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (remaining > 0) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) addFiles(e.dataTransfer.files);
        }}
      >
        {slots.map((slot, i) => (
          <div key={slot.url + i} className="chart-slot has-image">
            <img src={slot.url} alt={`${title} image ${i + 1}`} className="add-product-chart-img-preview" />
            <span className="chart-slot-index">{i + 1}</span>
            <div className="chart-slot-actions">
              <button type="button" onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label="Move left" title="Move left">
                ‹
              </button>
              <button type="button" onClick={() => openPicker(i)} disabled={disabled} aria-label="Replace image" title="Replace">
                ↺
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={disabled || i === slots.length - 1}
                aria-label="Move right"
                title="Move right"
              >
                ›
              </button>
              <button type="button" className="danger" onClick={() => remove(i)} disabled={disabled} aria-label="Remove image" title="Remove">
                ×
              </button>
            </div>
          </div>
        ))}

        {Array.from({ length: remaining }).map((_, i) => (
          <button
            key={`empty-${i}`}
            type="button"
            className="chart-slot empty"
            onClick={() => openPicker(null)}
            disabled={disabled}
            aria-label={`Add ${title} image`}
          >
            <span className="add-product-chart-icon-wrap" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </span>
            {i === 0 && <span className="chart-slot-hint">Add image</span>}
          </button>
        ))}
      </div>

      <p className="chart-slots-foot">
        {note || "Click a slot or drop up to 4 images. The first image shows first on the product page."}
      </p>
    </div>
  );
}
