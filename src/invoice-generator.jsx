import { useState, useRef, useEffect } from "react";

// ─── SETUP ─────────────────────────────────────────────────────────────────────
// Add this to your index.html <head> for PDF export to work:
// <script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"></script>

const TEMPLATES = {
  minimal: { name: "Minimal", accent: "#0f172a", bg: "#ffffff", secondary: "#64748b", border: "#e2e8f0" },
  bold:    { name: "Bold",    accent: "#dc2626", bg: "#ffffff", secondary: "#6b7280", border: "#f3f4f6" },
  dark:    { name: "Dark",    accent: "#22d3ee", bg: "#0f172a", secondary: "#94a3b8", border: "#1e293b", text: "#f1f5f9" },
};

const EMPTY_INVOICE = () => ({
  invoiceNumber: "INV-001",
  date: new Date().toISOString().split("T")[0],
  dueDate: "",
  fromName: "", fromEmail: "", fromAddress: "",
  toName: "",   toEmail: "",   toAddress: "",
  items: [{ id: Date.now(), description: "", qty: 1, rate: 0 }],
  notes: "",
  taxRate: 0,
  logo: null,
});

const LS_KEY = "billr_invoices";
const loadSaved  = () => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; } };
const persistAll = (list) => localStorage.setItem(LS_KEY, JSON.stringify(list));

export default function InvoiceGenerator() {
  const [template, setTemplate]       = useState("minimal");
  const [invoiceData, setInvoiceData] = useState(EMPTY_INVOICE);
  const [savedList, setSavedList]     = useState(loadSaved);
  const [toast, setToast]             = useState(null);
  const [exporting, setExporting]     = useState(false);
  const [showSaved, setShowSaved]     = useState(false);
  const previewRef = useRef(null);
  const t = TEMPLATES[template];
  const isDark = template === "dark";

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  const updateField = (field, value) => setInvoiceData(p => ({ ...p, [field]: value }));

  const updateItem = (id, field, value) =>
    setInvoiceData(p => ({ ...p, items: p.items.map(i => i.id === id ? { ...i, [field]: value } : i) }));

  const addItem = () =>
    setInvoiceData(p => ({ ...p, items: [...p.items, { id: Date.now(), description: "", qty: 1, rate: 0 }] }));

  const removeItem = (id) =>
    setInvoiceData(p => ({ ...p, items: p.items.filter(i => i.id !== id) }));

  const handleLogo = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => updateField("logo", ev.target.result);
    reader.readAsDataURL(file);
  };

  const subtotal = invoiceData.items.reduce((s, i) => s + i.qty * i.rate, 0);
  const tax      = subtotal * (invoiceData.taxRate / 100);
  const total    = subtotal + tax;

  const fmt = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(n);

  // ── PDF export via html2pdf ──────────────────────────────────────────────────
  const handleExportPDF = async () => {
    if (!window.html2pdf) {
      showToast("Add html2pdf script to index.html — see comments at top of file", "error");
      return;
    }
    setExporting(true);
    try {
      await window.html2pdf().set({
        margin: 0,
        filename: `${invoiceData.invoiceNumber || "invoice"}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      }).from(previewRef.current).save();
      showToast("PDF downloaded!");
    } catch {
      showToast("Export failed — try again", "error");
    }
    setExporting(false);
  };

  // ── Save / Load / Delete ─────────────────────────────────────────────────────
  const handleSave = () => {
    const entry = { ...invoiceData, savedAt: new Date().toISOString(), template };
    const updated = [entry, ...savedList.filter(s => s.invoiceNumber !== invoiceData.invoiceNumber)];
    setSavedList(updated);
    persistAll(updated);
    showToast(`Saved ${invoiceData.invoiceNumber}`);
  };

  const handleLoad = (entry) => {
    const { savedAt, template: tmpl, ...data } = entry;
    setInvoiceData(data);
    setTemplate(tmpl || "minimal");
    setShowSaved(false);
    showToast(`Loaded ${entry.invoiceNumber}`);
  };

  const handleDelete = (num) => {
    const updated = savedList.filter(s => s.invoiceNumber !== num);
    setSavedList(updated);
    persistAll(updated);
    showToast("Deleted");
  };

  const handleNew = () => setInvoiceData(EMPTY_INVOICE());

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", minHeight: "100vh", background: "#f8fafc", display: "flex", flexDirection: "column" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Playfair+Display:wght@700&display=swap" rel="stylesheet" />

      {/* Toast notification */}
      {toast && (
        <div style={{
          position: "fixed", top: 20, right: 20, zIndex: 9999,
          background: toast.type === "error" ? "#ef4444" : "#16a34a",
          color: "#fff", padding: "10px 20px", borderRadius: 8,
          fontSize: 13, fontWeight: 600, boxShadow: "0 4px 20px rgba(0,0,0,0.15)"
        }}>{toast.msg}</div>
      )}

      {/* ── HEADER ────────────────────────────────────────────────────────────── */}
      <div style={{ background: "#0f172a", padding: "13px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div>
            <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 21, color: "#f1f5f9" }}>Billr</span>
            <span style={{ fontSize: 10, color: "#475569", marginLeft: 8, textTransform: "uppercase", letterSpacing: 2 }}>Invoice Generator</span>
          </div>
          <div style={{ display: "flex", gap: 5 }}>
            {Object.entries(TEMPLATES).map(([key, val]) => (
              <button key={key} onClick={() => setTemplate(key)} style={{
                padding: "4px 11px", borderRadius: 5, border: "none", cursor: "pointer",
                fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5,
                background: template === key ? val.accent : "#1e293b",
                color: template === key ? (key === "dark" ? "#0f172a" : "#fff") : "#64748b",
              }}>{val.name}</button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <HBtn onClick={handleNew}>+ New</HBtn>
          <HBtn onClick={() => setShowSaved(s => !s)}>
            📂 Saved {savedList.length > 0 ? `(${savedList.length})` : ""}
          </HBtn>
          <HBtn onClick={handleSave} dark>💾 Save</HBtn>
          <HBtn onClick={handleExportPDF} accent disabled={exporting}>
            {exporting ? "Exporting…" : "↓ Export PDF"}
          </HBtn>
        </div>
      </div>

      {/* ── SAVED DRAWER ──────────────────────────────────────────────────────── */}
      {showSaved && (
        <div style={{
          position: "fixed", top: 50, right: 0, width: 300, height: "calc(100vh - 50px)",
          background: "#fff", borderLeft: "1px solid #e2e8f0", zIndex: 200,
          overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.08)"
        }}>
          <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid #f1f5f9" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#0f172a", textTransform: "uppercase", letterSpacing: 1.5 }}>Saved Invoices</span>
          </div>
          {savedList.length === 0
            ? <div style={{ padding: 24, color: "#94a3b8", fontSize: 13, textAlign: "center" }}>Nothing saved yet</div>
            : savedList.map(s => (
              <div key={s.invoiceNumber + s.savedAt} style={{ padding: "12px 18px", borderBottom: "1px solid #f8fafc", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a" }}>{s.invoiceNumber}</div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>{s.toName || "No client"} · {new Date(s.savedAt).toLocaleDateString("en-IN")}</div>
                </div>
                <div style={{ display: "flex", gap: 5 }}>
                  <button onClick={() => handleLoad(s)} style={{ fontSize: 11, padding: "4px 9px", borderRadius: 5, border: "1px solid #e2e8f0", background: "#f8fafc", cursor: "pointer", color: "#0f172a", fontWeight: 600 }}>Load</button>
                  <button onClick={() => handleDelete(s.invoiceNumber)} style={{ fontSize: 11, padding: "4px 9px", borderRadius: 5, border: "none", background: "#fee2e2", cursor: "pointer", color: "#dc2626", fontWeight: 600 }}>Del</button>
                </div>
              </div>
            ))
          }
        </div>
      )}

      {/* ── MAIN LAYOUT ───────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

        {/* LEFT — Form panel */}
        <div style={{ width: "42%", overflowY: "auto", padding: "22px 20px", background: "#fff", borderRight: "1px solid #e2e8f0" }}>

          <Sec title="Invoice Details">
            <Row>
              <Fld label="Invoice #" value={invoiceData.invoiceNumber} onChange={v => updateField("invoiceNumber", v)} />
              <Fld label="Date" type="date" value={invoiceData.date} onChange={v => updateField("date", v)} />
            </Row>
            <Fld label="Due Date (optional)" type="date" value={invoiceData.dueDate} onChange={v => updateField("dueDate", v)} />
          </Sec>

          <Sec title="Your Logo (optional)">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {invoiceData.logo && <img src={invoiceData.logo} alt="logo" style={{ height: 44, borderRadius: 6, objectFit: "contain", border: "1px solid #e2e8f0" }} />}
              <label style={{ padding: "7px 14px", borderRadius: 6, border: "2px dashed #cbd5e1", cursor: "pointer", fontSize: 12, color: "#64748b", fontWeight: 500 }}>
                {invoiceData.logo ? "Change Logo" : "Upload Logo"}
                <input type="file" accept="image/*" onChange={handleLogo} style={{ display: "none" }} />
              </label>
              {invoiceData.logo && <button onClick={() => updateField("logo", null)} style={{ fontSize: 11, color: "#ef4444", background: "none", border: "none", cursor: "pointer" }}>Remove</button>}
            </div>
          </Sec>

          <Sec title="From (You)">
            <Fld label="Your Name / Business" value={invoiceData.fromName} onChange={v => updateField("fromName", v)} placeholder="Padma Suman" />
            <Fld label="Email" value={invoiceData.fromEmail} onChange={v => updateField("fromEmail", v)} placeholder="you@email.com" />
            <Fld label="Address" value={invoiceData.fromAddress} onChange={v => updateField("fromAddress", v)} placeholder="Hyderabad, Telangana" textarea />
          </Sec>

          <Sec title="Bill To (Client)">
            <Fld label="Client Name / Business" value={invoiceData.toName} onChange={v => updateField("toName", v)} placeholder="Client Name" />
            <Fld label="Client Email" value={invoiceData.toEmail} onChange={v => updateField("toEmail", v)} placeholder="client@email.com" />
            <Fld label="Client Address" value={invoiceData.toAddress} onChange={v => updateField("toAddress", v)} placeholder="Mumbai, Maharashtra" textarea />
          </Sec>

          <Sec title="Line Items">
            {invoiceData.items.map((item, idx) => (
              <div key={item.id} style={{ background: "#f8fafc", borderRadius: 8, padding: "11px", marginBottom: 7, border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
                  <span style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.2 }}>Item {idx + 1}</span>
                  {invoiceData.items.length > 1 && (
                    <button onClick={() => removeItem(item.id)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 17, lineHeight: 1 }}>×</button>
                  )}
                </div>
                <Fld label="Description" value={item.description} onChange={v => updateItem(item.id, "description", v)} placeholder="e.g. Website design — 3 pages" />
                <Row>
                  <Fld label="Qty" type="number" value={item.qty} onChange={v => updateItem(item.id, "qty", parseFloat(v) || 0)} />
                  <Fld label="Rate (₹)" type="number" value={item.rate} onChange={v => updateItem(item.id, "rate", parseFloat(v) || 0)} />
                </Row>
                <div style={{ textAlign: "right", fontSize: 12, color: "#0f172a", fontWeight: 700 }}>= {fmt(item.qty * item.rate)}</div>
              </div>
            ))}
            <button onClick={addItem} style={{ width: "100%", padding: "9px", borderRadius: 8, border: "2px dashed #cbd5e1", background: "none", cursor: "pointer", color: "#64748b", fontSize: 13, fontWeight: 500, marginTop: 2 }}>
              + Add Line Item
            </button>
          </Sec>

          <Sec title="Totals & Notes">
            <Fld label="Tax / GST %" type="number" value={invoiceData.taxRate} onChange={v => updateField("taxRate", parseFloat(v) || 0)} />
            <Fld label="Notes / Payment Terms" value={invoiceData.notes} onChange={v => updateField("notes", v)} placeholder="Payment due within 7 days. Thank you for your business!" textarea />
          </Sec>
        </div>

        {/* RIGHT — Preview panel */}
        <div style={{ flex: 1, overflowY: "auto", padding: "22px 20px", background: "#f1f5f9", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: 2 }}>Live Preview</span>
            <span style={{ fontSize: 10, color: "#cbd5e1" }}>Updates as you type</span>
          </div>

          {/* ── INVOICE PREVIEW ── This div is captured for PDF ── */}
          <div ref={previewRef} style={{ background: t.bg, borderRadius: 10, padding: "46px 46px 38px", boxShadow: "0 4px 40px rgba(0,0,0,0.09)", color: t.text || "#0f172a", fontFamily: "'DM Sans', sans-serif" }}>

            {/* Invoice top */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32 }}>
              <div>
                {invoiceData.logo && <img src={invoiceData.logo} alt="logo" style={{ height: 50, objectFit: "contain", marginBottom: 10, display: "block" }} />}
                <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 700, color: t.accent, lineHeight: 1 }}>INVOICE</div>
                <div style={{ fontSize: 13, color: t.secondary, marginTop: 5 }}>{invoiceData.invoiceNumber}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 19, fontWeight: 700, color: t.text || "#0f172a" }}>{invoiceData.fromName || "Your Business"}</div>
                <div style={{ fontSize: 12, color: t.secondary, marginTop: 3 }}>{invoiceData.fromEmail}</div>
                <div style={{ fontSize: 12, color: t.secondary, whiteSpace: "pre-line", marginTop: 2 }}>{invoiceData.fromAddress}</div>
              </div>
            </div>

            <div style={{ height: 3, background: t.accent, marginBottom: 28, borderRadius: 2 }} />

            {/* Bill To + Dates */}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 32 }}>
              <div>
                <PLabel text="Bill To" c={t.secondary} />
                <div style={{ fontSize: 15, fontWeight: 700, color: t.text || "#0f172a" }}>{invoiceData.toName || "Client Name"}</div>
                <div style={{ fontSize: 12, color: t.secondary, marginTop: 2 }}>{invoiceData.toEmail}</div>
                <div style={{ fontSize: 12, color: t.secondary, whiteSpace: "pre-line", marginTop: 2 }}>{invoiceData.toAddress}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <DBlock label="Invoice Date" value={invoiceData.date} sc={t.secondary} tc={t.text} />
                {invoiceData.dueDate && <DBlock label="Due Date" value={invoiceData.dueDate} sc={t.secondary} tc={t.text} ac={t.accent} hi />}
              </div>
            </div>

            {/* Items table */}
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 24 }}>
              <thead>
                <tr style={{ background: t.accent }}>
                  {["Description", "Qty", "Rate", "Amount"].map((h, i) => (
                    <th key={h} style={{ padding: "9px 13px", textAlign: i === 0 ? "left" : "right", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.2, color: isDark ? "#0f172a" : "#fff" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invoiceData.items.map((item, idx) => (
                  <tr key={item.id} style={{ background: idx % 2 === 0 ? "transparent" : (isDark ? "rgba(255,255,255,0.03)" : "#f8fafc") }}>
                    <td style={{ padding: "11px 13px", fontSize: 13, color: t.text || "#0f172a", borderBottom: `1px solid ${t.border}` }}>{item.description || "—"}</td>
                    <td style={{ padding: "11px 13px", fontSize: 13, textAlign: "right", color: t.secondary, borderBottom: `1px solid ${t.border}` }}>{item.qty}</td>
                    <td style={{ padding: "11px 13px", fontSize: 13, textAlign: "right", color: t.secondary, borderBottom: `1px solid ${t.border}` }}>{fmt(item.rate)}</td>
                    <td style={{ padding: "11px 13px", fontSize: 13, textAlign: "right", fontWeight: 700, color: t.text || "#0f172a", borderBottom: `1px solid ${t.border}` }}>{fmt(item.qty * item.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals block */}
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 24 }}>
              <div style={{ minWidth: 250 }}>
                <TLine label="Subtotal" value={fmt(subtotal)} sc={t.secondary} tc={t.text} b={t.border} />
                {invoiceData.taxRate > 0 && <TLine label={`GST / Tax (${invoiceData.taxRate}%)`} value={fmt(tax)} sc={t.secondary} tc={t.text} b={t.border} />}
                <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0 2px", borderTop: `2px solid ${t.accent}`, marginTop: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: t.text || "#0f172a" }}>Total Due</span>
                  <span style={{ fontSize: 20, fontWeight: 700, color: t.accent }}>{fmt(total)}</span>
                </div>
              </div>
            </div>

            {/* Notes */}
            {invoiceData.notes && (
              <div style={{ padding: "13px 15px", background: isDark ? "rgba(255,255,255,0.05)" : "#f8fafc", borderRadius: 7, borderLeft: `3px solid ${t.accent}`, marginBottom: 24 }}>
                <PLabel text="Notes & Payment Terms" c={t.secondary} />
                <div style={{ fontSize: 13, color: t.secondary, whiteSpace: "pre-line", marginTop: 3 }}>{invoiceData.notes}</div>
              </div>
            )}

            {/* Footer */}
            <div style={{ paddingTop: 14, borderTop: `1px solid ${t.border}`, textAlign: "center", fontSize: 10, color: t.secondary }}>
              Generated with Billr
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helper components ─────────────────────────────────────────────────────────

function HBtn({ onClick, children, dark, accent, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: "7px 14px", borderRadius: 6, border: "none", cursor: disabled ? "not-allowed" : "pointer",
      fontSize: 11, fontWeight: 600, fontFamily: "inherit", opacity: disabled ? 0.6 : 1,
      background: accent ? "#0f172a" : dark ? "#1e40af" : "#1e293b",
      color: accent ? "#22d3ee" : "#94a3b8",
    }}>{children}</button>
  );
}

function Sec({ title, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 2, marginBottom: 9 }}>{title}</div>
      {children}
    </div>
  );
}

function Row({ children }) {
  return <div style={{ display: "flex", gap: 9 }}>{children}</div>;
}

function Fld({ label, value, onChange, type = "text", placeholder = "", textarea = false }) {
  const s = { width: "100%", padding: "7px 10px", borderRadius: 6, border: "1px solid #e2e8f0", fontSize: 13, color: "#0f172a", background: "#fff", outline: "none", fontFamily: "inherit", resize: "vertical", marginBottom: 7, boxSizing: "border-box" };
  return (
    <div style={{ flex: 1 }}>
      <label style={{ fontSize: 10, color: "#64748b", fontWeight: 600, display: "block", marginBottom: 3, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</label>
      {textarea
        ? <textarea rows={2} style={s} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
        : <input type={type} style={s} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      }
    </div>
  );
}

function PLabel({ text, c }) {
  return <div style={{ fontSize: 9, fontWeight: 700, color: c, textTransform: "uppercase", letterSpacing: 2, marginBottom: 5 }}>{text}</div>;
}

function DBlock({ label, value, sc, tc, ac, hi }) {
  return (
    <div style={{ marginBottom: 9 }}>
      <div style={{ fontSize: 9, color: sc, textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: hi ? 700 : 500, color: hi ? ac : (tc || "#0f172a") }}>
        {value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
      </div>
    </div>
  );
}

function TLine({ label, value, sc, tc, b }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: `1px solid ${b}` }}>
      <span style={{ fontSize: 13, color: sc }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: tc || "#0f172a" }}>{value}</span>
    </div>
  );
}
