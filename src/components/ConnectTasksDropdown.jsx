import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

// Multi-select dropdown for choosing which daily task(s) a roadmap connects to.
// Closed it shows the selected tasks; open it shows a checkbox list.
export default function ConnectTasksDropdown({ options = [], selected = [], onToggle, label = "Connect to task(s)" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open ]);
  const summary = selected.length ? selected.join(", ") : "Select task(s)";
  return (
    <div className="connect-dropdown" ref={ref}>
      <span className="when-label">{label}</span>
      <button type="button" className={`connect-dropdown-button ${open ? "open" : ""}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="connect-dropdown-value">{summary}</span>
        <span className="connect-dropdown-count">{selected.length} selected</span>
        <ChevronDown size={16} className="connect-dropdown-chevron" />
      </button>
      {open && (
        <div className="connect-dropdown-menu" role="listbox" aria-multiselectable="true" aria-label={label}>
          {options.length ? options.map((name) => {
            const checked = selected.includes(name);
            return (
              <label key={name} className={`connect-dropdown-option ${checked ? "selected" : ""}`}>
                <input type="checkbox" checked={checked} onChange={() => onToggle(name)} aria-label={`Connect to ${name}`} />
                <span>{name}</span>
                {checked && <Check size={15} className="connect-dropdown-check" />}
              </label>
            );
          }) : <p className="connect-dropdown-empty">No daily tasks yet. Create a timetable or a daily task first.</p>}
        </div>
      )}
    </div>
  );
}
