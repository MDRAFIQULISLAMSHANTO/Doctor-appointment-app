"use client";
// Code 128 barcode of a Patient ID. Any USB scanner or phone camera reads it;
// the scanner "types" the ID into the search bar and the patient opens.
import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

export function Barcode({ value, height = 36, width = 1.4, showText = false, className }: { value: string; height?: number; width?: number; showText?: boolean; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, { format: "CODE128", height, width, margin: 0, displayValue: showText, fontSize: 12, background: "transparent", lineColor: "#171717" });
    } catch {
      // An empty or invalid value simply shows nothing.
    }
  }, [value, height, width, showText]);
  return <svg ref={ref} role="img" aria-label={`Barcode for patient ID ${value}`} className={className} />;
}

/** The same barcode as an SVG string, for the printed prescription. */
export function barcodeSvg(value: string, opts: { height?: number; width?: number } = {}) {
  if (typeof document === "undefined" || !value) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, value, { format: "CODE128", height: opts.height ?? 34, width: opts.width ?? 1.3, margin: 0, displayValue: false, background: "transparent", lineColor: "#000" });
    return svg.outerHTML;
  } catch {
    return "";
  }
}
