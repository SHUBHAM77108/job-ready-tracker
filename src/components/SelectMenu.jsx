import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

// One select-style control used everywhere a roadmap choice is made:
// Connect to task(s), Weekly off and "How do you want to follow it?".
// No checkboxes or radio buttons — it looks and behaves like a select box.
// Closed it shows the current selection; open it shows the options to pick.

function useCloseOnOutside(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open, setOpen]);
  return ref;
}

function SelectShell({ label, summary, countText, open, setOpen, children, emptyText }) {
  const ref = useCloseOnOutside(open, setOpen);
  return (
    <div className="select-menu" ref={ref}>
      <span className="when-label">{label}</span>
      <button
        type="button"
        className={`select-menu-button ${open ? "open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="select-menu-value">{summary}</span>
        {countText && <span className="select-menu-count">{countText}</span>}
        <ChevronDown size={16} className="select-menu-chevron" />
      </button>
      {open && (
        <div className="select-menu-list" role="listbox" aria-label={label}>
          {children || <p className="select-menu-empty">{emptyText}</p>}
        </div>
      )}
    </div>
  );
}

// options: [{ value, label, hint? }] — selected: array of values
export function MultiSelectMenu({ label, options = [], selected = [], onToggle, placeholder = "Select", emptyText = "No options yet." }) {
  const [open, setOpen] = useState(false);
  const chosen = options.filter((o) => selected.includes(o.value));
  const summary = chosen.length ? chosen.map((o) => o.label).join(", ") : placeholder;
  return (
    <SelectShell
      label={label}
      summary={summary}
      countText={chosen.length ? `${chosen.length} selected` : ""}
      open={open}
      setOpen={setOpen}
      emptyText={emptyText}
    >
      {options.length ? options.map((option) => {
        const isSelected = selected.includes(option.value);
        return (
          <button
            key={String(option.value)}
            type="button"
            role="option"
            aria-selected={isSelected}
            className={`select-menu-option ${isSelected ? "selected" : ""}`}
            onClick={() => onToggle(option.value)}
          >
            <span className="select-menu-option-text">
              <span>{option.label}</span>
              {option.hint && <small>{option.hint}</small>}
            </span>
            {isSelected && <Check size={15} className="select-menu-check" />}
          </button>
        );
      }) : null}
    </SelectShell>
  );
}

// options: [{ value, label, hint? }] — value: the chosen value
export function SingleSelectMenu({ label, options = [], value, onChange, placeholder = "Select" }) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  return (
    <SelectShell
      label={label}
      summary={chosen ? chosen.label : placeholder}
      open={open}
      setOpen={setOpen}
      emptyText="No options yet."
    >
      {options.length ? options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="option"
            aria-selected={isSelected}
            className={`select-menu-option ${isSelected ? "selected" : ""}`}
            onClick={() => { onChange(option.value); setOpen(false); }}
          >
            <span className="select-menu-option-text">
              <span>{option.label}</span>
              {option.hint && <small>{option.hint}</small>}
            </span>
            {isSelected && <Check size={15} className="select-menu-check" />}
          </button>
        );
      }) : null}
    </SelectShell>
  );
}

export const WEEKLY_OFF_OPTIONS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

export function followOptions(includeFile = false) {
  const options = [
    { value: "one", label: "1 topic per day", hint: "One topic a day, steady pace" },
    { value: "two", label: "2 topics per day", hint: "Two topics a day, faster pace" },
    { value: "slots", label: "Different times (slots)", hint: "Next topic in each connected task/slot" },
  ];
  if (includeFile) options.push({ value: "file", label: "Use the Day column", hint: "Use the Day values from the CSV file" });
  options.push({ value: "custom", label: "Custom", hint: "Choose topics per day yourself" });
  return options;
}
