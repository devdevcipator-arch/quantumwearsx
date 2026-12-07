"use client";

import { useEffect, useRef, useState } from "react";
import { parseChartImages } from "@/lib/chart-images";

interface Props {
  value?: string; // stored chart field: one URL or a JSON array of URLs
  fallback: string;
  alt: string;
}

/**
 * Fills the chart card with a horizontally scrollable gallery.
 * Swipe, trackpad scroll, the arrow buttons or the dots move between images;
 * the card keeps its size whatever the number of images.
 */
export default function ChartGallery({ value, fallback, alt }: Props) {
  const parsed = parseChartImages(value);
  const images = parsed.length ? parsed : [fallback];
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = images.length > 1;

  // Track the visible slide while the user scrolls or swipes.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !many) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
        setIndex(Math.min(Math.max(i, 0), images.length - 1));
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [many, images.length]);

  // Reset when the images change (e.g. product data refresh).
  useEffect(() => {
    setIndex(0);
    trackRef.current?.scrollTo({ left: 0 });
  }, [value]);

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = (i + images.length) % images.length;
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
    setIndex(next);
  };

  return (
    <div className="chart-gallery absolute inset-0 w-full h-full">
      <div
        ref={trackRef}
        className="chart-gallery-track"
        tabIndex={many ? 0 : -1}
        aria-roledescription={many ? "carousel" : undefined}
        aria-label={many ? alt : undefined}
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            goTo(index + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            goTo(index - 1);
          }
        }}
      >
        {images.map((src, i) => (
          <div
            key={src + i}
            className="chart-gallery-slide"
            aria-roledescription={many ? "slide" : undefined}
            aria-label={many ? `${i + 1} of ${images.length}` : undefined}
          >
            <img
              src={src}
              alt={many ? `${alt} ${i + 1} of ${images.length}` : alt}
              className="product-view-section-img w-full h-full object-cover block"
              loading="lazy"
              draggable={false}
            />
          </div>
        ))}
      </div>

      <div className="product-view-section-gradient absolute inset-0 pointer-events-none" />

      {many && (
        <>
          <button
            type="button"
            className="chart-gallery-arrow prev"
            onClick={() => goTo(index - 1)}
            aria-label="Previous image"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            className="chart-gallery-arrow next"
            onClick={() => goTo(index + 1)}
            aria-label="Next image"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <div className="chart-gallery-counter" aria-hidden="true">
            {index + 1} / {images.length}
          </div>

          <div className="chart-gallery-dots">
            {images.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`chart-gallery-dot ${i === index ? "active" : ""}`}
                onClick={() => goTo(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
