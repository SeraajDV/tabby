// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Scanner } from "../components/Scanner";

const { createWorker, recognize, terminate, createObjectURL, revokeObjectURL } = vi.hoisted(() => ({
  createWorker: vi.fn(), recognize: vi.fn(), terminate: vi.fn(), createObjectURL: vi.fn(), revokeObjectURL: vi.fn(),
}));
vi.mock("tesseract.js", () => ({ createWorker }));
vi.mock("next/image", () => ({ default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) }));

describe("receipt scanner", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    createObjectURL.mockImplementation((file: File) => `blob:${file.name}`);
    recognize.mockResolvedValue({ data: { text: "Corner Coffee\nTOTAL 42.50\n01/12/2026" } });
    terminate.mockResolvedValue(undefined);
    createWorker.mockResolvedValue({ recognize, terminate });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function render(onScanned = vi.fn(), onManual = vi.fn()) {
    act(() => root.render(createElement(Scanner, { onScanned, onManual })));
  }

  function input(id = "receipt-upload") { return container.querySelector<HTMLInputElement>(`#${id}`)!; }
  function button(text: string) { return [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(text))!; }

  function select(file: File, id = "receipt-upload") {
    const element = input(id);
    Object.defineProperty(element, "files", { configurable: true, value: [file] });
    act(() => element.dispatchEvent(new Event("change", { bubbles: true })));
  }

  it("offers separate photo and rear-camera pickers", () => {
    render();
    const photo = vi.spyOn(input(), "click").mockImplementation(() => {});
    const camera = vi.spyOn(input("receipt-camera"), "click").mockImplementation(() => {});
    expect(input().accept).toBe("image/jpeg,image/png,image/webp");
    expect(input().hasAttribute("capture")).toBe(false);
    expect(input("receipt-camera").accept).toBe(input().accept);
    expect(input("receipt-camera").getAttribute("capture")).toBe("environment");
    act(() => button("Choose photo").click());
    expect(photo).toHaveBeenCalledOnce();
    expect(camera).not.toHaveBeenCalled();
    act(() => button("Use camera").click());
    expect(camera).toHaveBeenCalledOnce();
  });

  it.each(["receipt-upload", "receipt-camera"])("previews and scans an image from %s through the same OCR flow", async (id) => {
    const onScanned = vi.fn();
    const file = new File(["receipt"], "receipt.jpg", { type: "image/jpeg" });
    render(onScanned);
    expect(button("Scan receipt").disabled).toBe(true);
    select(file, id);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:receipt.jpg");
    expect(container.querySelector(".has-preview")).not.toBeNull();
    expect(button("Scan receipt").disabled).toBe(false);
    await act(async () => button("Scan receipt").click());
    expect(recognize).toHaveBeenCalledWith(file);
    expect(onScanned).toHaveBeenCalledWith(expect.objectContaining({ merchant: "Corner Coffee", amount: "42.50", date: "2026-12-01", file }));
    expect(terminate).toHaveBeenCalledOnce();
  });

  it.each(["", "application/octet-stream"])("accepts camera files with MIME type '%s' when the extension is supported and resets the picker for retries", async (type) => {
    const onScanned = vi.fn();
    const file = new File(["receipt"], "receipt.png", { type });
    render(onScanned);
    select(file, "receipt-camera");
    expect(input("receipt-camera").value).toBe("");
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ name: "receipt.png", type: "image/png" }));
    await act(async () => button("Scan receipt").click());
    expect(onScanned).toHaveBeenCalledWith(expect.objectContaining({ file: expect.objectContaining({ type: "image/png" }) }));
  });

  it("validates both pickers without discarding an existing selection", () => {
    render();
    select(new File(["receipt"], "receipt.webp", { type: "image/webp" }));
    select(new File(["receipt"], "receipt.gif", { type: "image/gif" }), "receipt-camera");
    expect(container.querySelector("[role=alert]")?.textContent).toBe("Choose a JPG, PNG or WebP under 10 MB.");
    expect(button("Scan receipt").disabled).toBe(false);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:receipt.webp");
    select(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" }));
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    select(new File(["receipt"], "new.jpg", { type: "image/jpeg" }), "receipt-camera");
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:receipt.webp");
    act(() => root.unmount());
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:new.jpg");
  });

  it("keeps manual entry available and reports OCR failure", async () => {
    const onManual = vi.fn();
    recognize.mockResolvedValueOnce({ data: { text: "" } });
    render(vi.fn(), onManual);
    act(() => button("Enter manually").click());
    expect(onManual).toHaveBeenCalledOnce();
    select(new File(["receipt"], "receipt.jpg", { type: "image/jpeg" }), "receipt-camera");
    await act(async () => button("Scan receipt").click());
    expect(container.querySelector("[role=alert]")?.textContent).toContain("No readable text");
    expect(button("Scan receipt").disabled).toBe(false);
  });
});
