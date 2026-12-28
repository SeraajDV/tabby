"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { parseReceipt, type ReceiptSuggestion } from "../lib/finance";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];

function receiptFile(file: File) {
  if (imageTypes.includes(file.type)) return file;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const type = extension === "jpg" || extension === "jpeg" ? "image/jpeg" : extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : undefined;
  return (!file.type || file.type === "application/octet-stream") && type ? new File([file], file.name, { type, lastModified: file.lastModified }) : null;
}

export function Scanner({ onScanned, onManual }: { onScanned: (value: ReceiptSuggestion) => void; onManual: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [raw, setRaw] = useState("");
  const [pending, setPending] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const cancel = useRef(false);

  useEffect(() => {
    cancel.current = false;
    return () => { cancel.current = true; };
  }, []);

  useEffect(() => {
    if (!preview) return;
    return () => { URL.revokeObjectURL(preview); };
  }, [preview]);

  function selectFile(input: HTMLInputElement) {
    const selected = input.files?.[0];
    input.value = "";
    if (!selected) return;
    const image = receiptFile(selected);
    if (!image || image.size > 10 * 1024 * 1024) { setError("Choose a JPG, PNG or WebP under 10 MB."); return; }
    if (image !== file) { setFile(image); setPreview(URL.createObjectURL(image)); }
    setError(""); setRaw("");
  }

  async function scan() {
    if (!file) return;
    setPending(true); setError(""); setRaw(""); setProgress("Getting the scanner ready…"); cancel.current = false;
    let worker: Awaited<ReturnType<typeof import("tesseract.js").createWorker>> | undefined;
    try {
      const { createWorker } = await import("tesseract.js");
      if (cancel.current) return;
      worker = await createWorker("eng", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: "/ocr/lang", logger: (message) => { if (cancel.current) return; if (message.status === "recognizing text") setProgress(`Reading receipt… ${Math.round((message.progress ?? 0) * 100)}%`); else setProgress("Getting the scanner ready…"); } });
      if (cancel.current) return;
      const result = await worker.recognize(file);
      if (cancel.current) return;
      setRaw(result.data.text);
      if (!result.data.text.trim()) { setError("No readable text was found. Try a brighter, clearer photo or enter it manually."); return; }
      onScanned({ ...parseReceipt(result.data.text), file });
    } catch { if (!cancel.current) setError("The scanner could not read this receipt. Try again or enter it manually."); } finally { await worker?.terminate(); if (!cancel.current) setPending(false); }
  }

  return <section className="panel scanner">
    <div className="panel-heading"><div><h2>Give it a little scan<span>.</span></h2><p>Private, on-device recognition. No AI key required.</p></div><span className="assistant-icon">⌁</span></div>
    <div className="scan-grid">
      <div className="upload-area">
        <input ref={upload} id="receipt-upload" type="file" accept={imageTypes.join(",")} aria-label="Choose a receipt photo" hidden disabled={pending} onChange={(event) => selectFile(event.currentTarget)} />
        <input ref={camera} id="receipt-camera" type="file" accept={imageTypes.join(",")} capture="environment" aria-label="Capture a receipt photo" hidden disabled={pending} onChange={(event) => selectFile(event.currentTarget)} />
        <span>⌁</span><strong>Choose a receipt photo.</strong>
        <p>Use an existing photo or take a new one. JPG, PNG or WebP, up to 10 MB.</p>
        <div className="scan-picker-actions"><button type="button" className="button secondary" disabled={pending} onClick={() => upload.current?.click()}>Choose photo</button><button type="button" className="button secondary" disabled={pending} onClick={() => camera.current?.click()}>Use camera</button></div>
        <small>We never send the image to an AI provider.</small>
      </div>
      <div className={preview ? "scan-info has-preview" : "scan-info"}>
        {preview ? <Image src={preview} alt="Receipt to scan" width={220} height={160} unoptimized /> : <div className="receipt-illustration">✳<i /><i /><i /><i /><i /></div>}
        <h3>{preview ? "Looking good?" : "A little tip."}</h3><p>{preview ? "Make sure the merchant and total are clear, then give it a scan." : "Use a flat, well-lit photo. We’ll suggest fields; you always review them before saving."}</p>
      </div>
    </div>
    {error && <p className="error" role="alert">{error}</p>}{pending && <p role="status">{progress}</p>}{raw && <details><summary>Recognized text</summary><pre>{raw}</pre></details>}
    <div className="scan-actions"><button className="button primary" disabled={!file || pending} onClick={scan}>{pending ? "Scanning…" : "Scan receipt"} <span>↗</span></button><button className="button secondary" onClick={onManual}>Enter manually</button></div>
  </section>;
}
