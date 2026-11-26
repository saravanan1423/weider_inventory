import React, { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {
  Camera,
  Download,
  Printer,
  QrCode,
  Search,
  Upload,
  X,
} from "lucide-react";
import { api } from "../lib/api";

export function productCodeForId(id) {
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) return "";
  return String(100000 + Math.trunc(numericId));
}

export function getProductCode(product) {
  if (!product) return "";
  return String(product.productCode || productCodeForId(product.id) || "");
}

export function extractProductCode(rawValue) {
  const text = String(rawValue ?? "").trim();
  if (!text) return "";
  try {
    if (/^https?:\/\//i.test(text)) {
      const url = new URL(text);
      const param =
        url.searchParams.get("code") || url.searchParams.get("productCode");
      if (param) return param.trim();
    }
  } catch {
    // Fall back to direct string lookup.
  }
  return text;
}

function buildQrSvgData(code) {
  const value = String(code ?? "").trim();
  if (!value) return null;
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const margin = 2;
  const viewBoxSize = size + margin * 2;
  const paths = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        paths.push(`M${col + margin} ${row + margin}h1v1h-1z`);
      }
    }
  }
  return { viewBoxSize, pathData: paths.join("") };
}

function productSubtitle(product) {
  if (!product) return "";
  if (product.productName === "Other") {
    return product.name || product.productName;
  }
  return [product.brand, product.model].filter(Boolean).join(" ") || product.productName;
}

export function ProductQrLabel({ product, codeOverride }) {
  const code = codeOverride || getProductCode(product);
  const svgData = useMemo(() => buildQrSvgData(code), [code]);
  if (!code || !svgData) return null;
  const subtitle = productSubtitle(product);

  return (
    <div
      className="qr-sticker-label"
      data-qr-code={code}
      aria-label={`QR label ${code} (2 cm by 2.5 cm)`}
    >
      <div className="qr-sticker-code-wrap">
        <svg
          className="qr-sticker-svg"
          viewBox={`0 0 ${svgData.viewBoxSize} ${svgData.viewBoxSize}`}
          role="img"
          aria-label={`QR code for ${code}`}
          shapeRendering="crispEdges"
        >
          <rect
            width={svgData.viewBoxSize}
            height={svgData.viewBoxSize}
            fill="#ffffff"
          />
          <path d={svgData.pathData} fill="#000000" />
        </svg>
      </div>
      <div className="qr-sticker-footer">
        <strong className="qr-sticker-number">{code}</strong>
        {subtitle && <span className="qr-sticker-meta">{subtitle}</span>}
      </div>
    </div>
  );
}

function formatWarrantySummary(product) {
  if (!product || product.warranty !== "yes") return "No";
  const coverageLabel =
    product.coverage === "replacement" ? "Replacement" : "Service";
  const unitMap = {
    years: ["Year", "Years"],
    months: ["Month", "Months"],
    days: ["Day", "Days"],
  };
  const [singular, plural] = unitMap[product.warrantyUnit || "years"] || [
    "Year",
    "Years",
  ];
  const durationLabel = product.years
    ? `${product.years} ${Number(product.years) === 1 ? singular : plural}`
    : "";
  return [coverageLabel, durationLabel].filter(Boolean).join(" · ");
}

function productDetailRows(product) {
  const rows = [
    ["Unique Number", getProductCode(product) || "—"],
    ["Product Name", product.productName || "—"],
    ["S.No", product.sNo || "—"],
  ];
  if (product.productName === "Other") {
    rows.push(["Name", product.name || "—"]);
    rows.push(["Quantity", product.quantity || "—"]);
  } else {
    rows.push(["Brand", product.brand || "—"]);
    if (product.productName !== "Junction Box") {
      rows.push(["Model", product.model || "—"]);
    }
    if (product.productName === "Load Cell") {
      rows.push(["Capacity", product.capacity || "—"]);
      rows.push(["Classification", product.classification || "—"]);
      rows.push(["Cable Length", product.cableLength || "—"]);
    }
    if (product.productName === "Junction Box") {
      rows.push(["Digital / Analog", product.signalType || "—"]);
      rows.push(["No. of Load Cells", product.loadCellCount || "—"]);
    }
    if (product.productName === "Jumbo Display") {
      rows.push(["Display Size", product.displaySize || "—"]);
    }
  }
  rows.push(["Warranty", formatWarrantySummary(product)]);
  rows.push(["Remarks", product.remarks || "—"]);
  return rows;
}

export function QrLabelModal({
  product,
  title = "Product QR Label",
  notice = "",
  onClose,
  onPrint = () => window.print(),
}) {
  const code = getProductCode(product);
  const svgData = useMemo(() => buildQrSvgData(code), [code]);

  function downloadSvg() {
    if (!svgData || !code) return;
    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="2cm" height="2.5cm" viewBox="0 0 200 250">
  <rect width="200" height="250" fill="#ffffff"/>
  <g transform="translate(17.5,12) scale(${(165 / svgData.viewBoxSize).toFixed(4)})">
    <rect width="${svgData.viewBoxSize}" height="${svgData.viewBoxSize}" fill="#ffffff"/>
    <path d="${svgData.pathData}" fill="#000000"/>
  </g>
  <text x="100" y="210" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#0f172a">${code}</text>
  <text x="100" y="232" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#475569">${productSubtitle(product).replace(/[<>&"]/g, "")}</text>
</svg>`;
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `product-${code}-2x2.5cm.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="modal-backdrop qr-modal-backdrop">
      <div
        className="preview-modal qr-label-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="preview-toolbar">
          <strong>{title}</strong>
          <div>
            <button type="button" className="button" onClick={downloadSvg}>
              <Download size={16} />
              Download SVG
            </button>
            <button
              type="button"
              className="button primary"
              onClick={onPrint}
            >
              <Printer size={16} />
              Print QR (2 x 2.5 cm)
            </button>
            <button
              type="button"
              className="button"
              aria-label="Close QR label"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="qr-label-body">
          {notice && <p className="qr-label-notice">{notice}</p>}
          <div className="qr-label-preview-stage">
            <ProductQrLabel product={product} />
          </div>
          <div className="qr-label-summary">
            <div>
              <span>Unique Number</span>
              <strong>{code}</strong>
            </div>
            <div>
              <span>Sticker Size</span>
              <strong>2 cm x 2.5 cm</strong>
            </div>
            <div>
              <span>Product</span>
              <strong>{productSubtitle(product)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function QrLookupModal({
  products = [],
  onClose,
  onOpenProduct,
  onShowQrLabel,
}) {
  const [codeInput, setCodeInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("");
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const frameRef = useRef(null);
  const inputRef = useRef(null);

  function stopCamera() {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStatus("");
  }

  useEffect(() => {
    inputRef.current?.focus();
    return () => stopCamera();
  }, []);

  function findLocalProduct(code) {
    const normalized = code.trim().toLowerCase();
    return (
      products.find(
        (item) => getProductCode(item).toLowerCase() === normalized,
      ) || null
    );
  }

  async function lookupCode(rawValue) {
    const code = extractProductCode(rawValue);
    if (!code) {
      setError("Enter a unique number or scan a QR code.");
      return;
    }
    setCodeInput(code);
    setBusy(true);
    setError("");
    try {
      const product = await api(
        `/products/lookup?code=${encodeURIComponent(code)}`,
      );
      setResult(product);
    } catch (e) {
      // Older running Flask instances return an HTML 404 (parsed by api.js as
      // "Unable to connect to the quotation server.") before backend restart.
      const localMatch = findLocalProduct(code);
      if (
        localMatch &&
        (e.message === "Unable to connect to the quotation server." ||
          e.status !== 404)
      ) {
        setResult(localMatch);
      } else if (
        !localMatch &&
        e.message === "Unable to connect to the quotation server."
      ) {
        setResult(null);
        setError(`No product found for code ${code}.`);
      } else {
        setResult(null);
        setError(e.message || "Product not found.");
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    let cancelled = false;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    video.play().catch(() => {});

    const detector =
      typeof window !== "undefined" && "BarcodeDetector" in window
        ? new window.BarcodeDetector({ formats: ["qr_code"] })
        : null;

    const scanFrame = async () => {
      if (cancelled || !streamRef.current || !videoRef.current) return;
      const currentVideo = videoRef.current;
      if (currentVideo.readyState >= 2 && currentVideo.videoWidth > 0) {
        if (detector) {
          try {
            const codes = await detector.detect(currentVideo);
            if (codes.length > 0 && codes[0].rawValue) {
              stopCamera();
              await lookupCode(codes[0].rawValue);
              return;
            }
          } catch {
            // Fall back to jsQR below.
          }
        }
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = currentVideo.videoWidth;
          canvas.height = currentVideo.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const decoded = jsQR(
              imageData.data,
              imageData.width,
              imageData.height,
            );
            if (decoded?.data) {
              stopCamera();
              await lookupCode(decoded.data);
              return;
            }
          }
        }
      }
      if (!cancelled) {
        frameRef.current = requestAnimationFrame(scanFrame);
      }
    };

    frameRef.current = requestAnimationFrame(scanFrame);
    return () => {
      cancelled = true;
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [cameraActive]);

  async function startCameraScan() {
    if (!navigator?.mediaDevices?.getUserMedia) {
      setError(
        typeof window !== "undefined" && !window.isSecureContext
          ? "Live camera requires HTTPS or http://localhost. Use Scan QR Image or enter/scan the unique number with a barcode scanner above."
          : "Camera scanning is unavailable in this browser. Enter the unique number or upload a QR image.",
      );
      return;
    }
    stopCamera();
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraStatus("Point camera at a 2 x 2.5 cm product QR code...");
      setCameraActive(true);
    } catch {
      stopCamera();
      setError(
        "Unable to access camera. Check camera permissions or enter the unique number manually.",
      );
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not load image."));
        el.src = url;
      });
      const baseW = img.naturalWidth || img.width || 300;
      const baseH = img.naturalHeight || img.height || 300;
      const scale = Math.max(1, Math.ceil(400 / Math.min(baseW, baseH)));
      const padding = 24;
      const canvas = document.createElement("canvas");
      canvas.width = baseW * scale + padding * 2;
      canvas.height = baseH * scale + padding * 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, padding, padding, baseW * scale, baseH * scale);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setError("No QR code detected in the selected image.");
        return;
      }
      await lookupCode(decoded.data);
    } catch (e) {
      setError(e.message || "Could not scan QR image.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <div className="modal-backdrop">
      <div
        className="preview-modal qr-lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Scan QR or Enter Number"
      >
        <div className="preview-toolbar">
          <strong>
            <QrCode size={18} />
            Scan QR / Lookup Unique Number
          </strong>
          <div>
            <button
              type="button"
              className="button"
              aria-label="Close scanner"
              onClick={() => {
                stopCamera();
                onClose();
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="qr-lookup-body">
          <form
            className="qr-lookup-form"
            onSubmit={(e) => {
              e.preventDefault();
              lookupCode(codeInput);
            }}
          >
            <input
              ref={inputRef}
              aria-label="Unique product number"
              placeholder="Scan QR or enter unique number (e.g. 100001)"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
            />
            <button className="button primary" type="submit" disabled={busy}>
              <Search size={16} />
              {busy ? "Searching..." : "Find Product"}
            </button>
          </form>

          <div className="qr-scan-actions">
            {cameraActive ? (
              <button
                type="button"
                className="button"
                onClick={stopCamera}
              >
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                className="button"
                onClick={startCameraScan}
              >
                <Camera size={16} />
                Scan with Camera
              </button>
            )}
            <label className="button qr-upload-button">
              <Upload size={16} />
              Scan QR Image
              <input
                type="file"
                accept="image/*"
                aria-label="Upload QR image"
                onChange={handleImageUpload}
              />
            </label>
          </div>

          {cameraActive && (
            <div className="qr-camera-box">
              <video ref={videoRef} playsInline muted />
              <canvas ref={canvasRef} hidden />
              {cameraStatus && <p>{cameraStatus}</p>}
            </div>
          )}

          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}

          {result && (
            <section
              className="qr-result-card"
              aria-label="Scanned product details"
            >
              <div className="qr-result-header">
                <div>
                  <span className="product-type-badge">
                    {result.productName}
                  </span>
                  <h3>
                    {result.productName === "Other"
                      ? result.name || "Other Product"
                      : [result.brand, result.model].filter(Boolean).join(" ")}
                  </h3>
                  <p>
                    Unique Number: <strong>{getProductCode(result)}</strong>
                  </p>
                </div>
                <ProductQrLabel product={result} />
              </div>
              <dl className="qr-detail-grid">
                {productDetailRows(result).map(([label, value]) => (
                  <div key={label} className="qr-detail-item">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="qr-result-actions">
                {onShowQrLabel && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => onShowQrLabel(result)}
                  >
                    <Printer size={16} />
                    Print QR (2 x 2.5 cm)
                  </button>
                )}
                {onOpenProduct && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => {
                      stopCamera();
                      onOpenProduct(result);
                    }}
                  >
                    Open Product
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
