import React, { useState, useEffect, useRef } from "react";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";

export default function App() {
  const [fileObject, setFileObject] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(4);
  const [margin, setMargin] = useState(10);
  const [spacing, setSpacing] = useState(5);
  const [stickerWidth, setStickerWidth] = useState(50);
  const [stickerHeight, setStickerHeight] = useState(50);
  const [autoFit, setAutoFit] = useState(true);
  const [zoom, setZoom] = useState(0.7);

  const previewRef = useRef(null);

  const A4_WIDTH = 210;
  const A4_HEIGHT = 297;
  const MM_TO_PT = 2.83465;

  useEffect(() => {
    if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
  }, []);

  const clampZoom = (value) => Math.min(Math.max(value, 0.2), 4);

  useEffect(() => {
    const wrapper = previewRef.current;
    if (!wrapper) return;

    const handleWheel = (e) => {
      e.preventDefault();
      const zoomIntensity = 0.0015;
      const delta = -e.deltaY * zoomIntensity;
      setZoom((z) => clampZoom(z + delta));
    };

    wrapper.addEventListener("wheel", handleWheel, { passive: false });

    return () => wrapper.removeEventListener("wheel", handleWheel);
  }, []);

  useEffect(() => {
    const renderPreview = async () => {
      if (!fileObject) return;

      try {
        setError(null);

        if (fileObject.type.startsWith("image/")) {
          const reader = new FileReader();
          reader.onload = () => setPreviewImage(reader.result);
          reader.readAsDataURL(fileObject);
          return;
        }

        if (fileObject.type === "application/pdf") {
          const arrayBuffer = await fileObject.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
          const pdf = await loadingTask.promise;
          const page = await pdf.getPage(1);
          const viewport = page.getViewport({ scale: 2 });

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          canvas.width = viewport.width;
          canvas.height = viewport.height;

          await page.render({ canvasContext: context, viewport }).promise;
          setPreviewImage(canvas.toDataURL("image/png"));
        }
      } catch (err) {
        setError(err.message);
        setPreviewImage(null);
      }
    };

    renderPreview();
  }, [fileObject]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const name = file.name.toLowerCase();

    if (name.endsWith(".pdf") || name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg")) {
      setFileObject(file);
      setZoom(0.7);
      setError(null);
    } else {
      setError("Upload PDF, PNG, JPG or JPEG file only.");
      setFileObject(null);
    }
  };

  const calculateAutoFit = () => {
    const safeRows = Math.max(1, Number(rows) || 1);
    const safeCols = Math.max(1, Number(cols) || 1);
    const safeMargin = Number(margin) || 0;
    const safeSpacing = Number(spacing) || 0;

    const usableWidth = A4_WIDTH - safeMargin * 2 - safeSpacing * (safeCols - 1);
    const usableHeight = A4_HEIGHT - safeMargin * 2 - safeSpacing * (safeRows - 1);

    return {
      width: usableWidth / safeCols,
      height: usableHeight / safeRows
    };
  };

  const getStickerSize = () => {
    if (autoFit) return calculateAutoFit();
    return { width: stickerWidth, height: stickerHeight };
  };

  const buildPdfBlob = async () => {
    const newPdf = await PDFDocument.create();
    const page = newPdf.addPage([A4_WIDTH * MM_TO_PT, A4_HEIGHT * MM_TO_PT]);

    const { width, height } = getStickerSize();

    const bytes = await fileObject.arrayBuffer();
    let embedded;

    if (fileObject.type === "application/pdf") {
      const pages = await newPdf.embedPdf(bytes);
      embedded = pages[0];
    } else {
      embedded = fileObject.type === "image/png" ? await newPdf.embedPng(bytes) : await newPdf.embedJpg(bytes);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = margin + c * (width + spacing);
        const y = margin + r * (height + spacing);

        const draw = {
          x: x * MM_TO_PT,
          y: (A4_HEIGHT - y - height) * MM_TO_PT,
          width: width * MM_TO_PT,
          height: height * MM_TO_PT
        };

        if (fileObject.type === "application/pdf") page.drawPage(embedded, draw);
        else page.drawImage(embedded, draw);
      }
    }

    const pdfBytes = await newPdf.save();
    return new Blob([pdfBytes], { type: "application/pdf" });
  };

  const generatePDF = async () => {
    if (!fileObject) return setError("Upload file first");

    try {
      const blob = await buildPdfBlob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "stickers-a4.pdf";
      link.click();
    } catch (err) {
      setError(err.message);
    }
  };

  const printPDF = async () => {
    if (!fileObject) return setError("Upload file first");

    try {
      const blob = await buildPdfBlob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank").print();
    } catch (err) {
      setError(err.message);
    }
  };

  const { width, height } = getStickerSize();

  return (
    <div style={styles.app}>
      <div style={{ display: "flex", width: "100%", height: "100%" }}>
        <div style={styles.leftPanel}>
          <div style={styles.previewHeader}>
            <button style={styles.zoomBtn} onClick={() => setZoom(z => clampZoom(z - 0.1))}>➖</button>
            <span style={{ margin: "0 12px", fontWeight: 600 }}>{Math.round(zoom * 100)}%</span>
            <button style={styles.zoomBtn} onClick={() => setZoom(z => clampZoom(z + 0.1))}>➕</button>
          </div>

          <div style={styles.previewWrapper} ref={previewRef}>
            {previewImage ? (
              <div style={{ ...styles.paper, transform: `scale(${zoom})` }}>
                {Array.from({ length: rows * cols }).map((_, index) => {
                  const r = Math.floor(index / cols);
                  const c = index % cols;
                  const x = margin + c * (width + spacing);
                  const y = margin + r * (height + spacing);
                  return (
                    <img
                      key={index}
                      src={previewImage}
                      alt="sticker"
                      style={{
                        position: "absolute",
                        left: `${x}mm`,
                        top: `${y}mm`,
                        width: `${width}mm`,
                        height: `${height}mm`,
                        objectFit: "contain",
                        border: "1px solid #e5e7eb",
                        borderRadius: 4,
                        background: "#fff"
                      }}
                    />
                  );
                })}
              </div>
            ) : (
              <div style={styles.previewPlaceholder}>
                Upload a PDF or Image to see A4 preview
              </div>
            )}
          </div>
        </div>

        <div style={styles.rightPanel}>
          <div style={styles.controlCard}>
            <h2 style={styles.title}>Sticker Print Setup</h2>

            <div style={styles.field}>
              <label style={styles.label}>Select File</label>
              <label style={styles.customFileUpload}>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/jpg"
                  onChange={handleFileUpload}
                  style={{ display: "none" }}
                />
                Choose File
              </label>
              <div style={styles.fileName}>{fileObject ? fileObject.name : "No file selected"}</div>
            </div>

            <div style={styles.grid}>
              {renderInput("Rows", rows, setRows)}
              {renderInput("Columns", cols, setCols)}
              {renderInput("Margin (mm)", margin, setMargin)}
              {renderInput("Spacing (mm)", spacing, setSpacing)}
            </div>

            <div style={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={autoFit}
                onChange={() => setAutoFit(!autoFit)}
              />
              <span style={{ marginLeft: 8 }}>Auto Fit Sticker Size</span>
            </div>

            {!autoFit && (
              <div style={styles.grid}>
                {renderInput("Width (mm)", stickerWidth, setStickerWidth)}
                {renderInput("Height (mm)", stickerHeight, setStickerHeight)}
              </div>
            )}

            <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
              <button style={{ ...styles.primaryButton, flex: 1 }} onClick={generatePDF}>
                Download PDF
              </button>
              <button style={{ ...styles.primaryButton, flex: 1, background: '#10b981' }} onClick={printPDF}>
                Print PDF
              </button>
            </div>

            {error && <div style={styles.error}>{error}</div>}

            <div style={styles.branding}>
              Developed by <b>Sandeep Mandloi</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderInput(label, value, setter) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const raw = e.target.value;
          setter(raw === "" ? "" : parseFloat(raw) || value);
        }}
        style={styles.input}
      />
    </div>
  );
}

const styles = {
  app:{display:"flex",height:"100vh",width:"100vw",background:"#f1f5f9",fontFamily:"Segoe UI"},
  leftPanel:{width:"65%",background:"#e2e8f0",display:"flex",flexDirection:"column"},
  previewHeader:{padding:12,display:"flex",justifyContent:"center",alignItems:"center",background:"#cbd5e1"},
  zoomBtn:{padding:"6px 12px",borderRadius:6,border:"1px solid #64748b",background:"white",cursor:"pointer"},
  previewWrapper:{flex:1,overflow:"auto",padding:20},
  paper:{position:"relative",width:"210mm",height:"297mm",background:"#fff",boxShadow:"0 20px 40px rgba(0,0,0,0.12)",borderRadius:8,transformOrigin:"top left"},
  previewPlaceholder:{color:"#334155",fontSize:16},
  rightPanel:{width:"35%",background:"#fff",borderLeft:"1px solid #cbd5e1",display:"flex",justifyContent:"center",paddingTop:40,pointerEvents:"auto"},
  controlCard:{width:"85%",maxWidth:420},
  title:{marginBottom:25,fontSize:22,fontWeight:600,color:"#0f172a"},
  field:{display:"flex",flexDirection:"column",marginBottom:18},
  label:{fontSize:13,fontWeight:600,marginBottom:6},
  input:{padding:"10px",borderRadius:8,border:"1px solid #cbd5e1"},
  customFileUpload:{padding:"10px",background:"#e0f2fe",border:"1px solid #38bdf8",borderRadius:6,cursor:"pointer"},
  fileName:{marginTop:6,fontSize:12,color:"#475569"},
  grid:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18},
  checkboxRow:{display:"flex",alignItems:"center",marginBottom:20},
  primaryButton:{padding:"12px",background:"#0ea5e9",color:"white",border:"none",borderRadius:6,cursor:"pointer"},
  error:{marginTop:15,padding:10,background:"#fee2e2",color:"#b91c1c",borderRadius:6},
  branding:{marginTop:30,fontSize:14,color:"#475569",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}
};
