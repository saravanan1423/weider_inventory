import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Plus } from "lucide-react";

export function matchesMasterItem(value, items = []) {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!normalized) return false;
  return items.some((item) => item.name.trim().toLowerCase() === normalized);
}

export default function MasterCombobox({
  value = "",
  items = [],
  masterLabel,
  placeholder,
  ariaLabel,
  required = false,
  disabled = false,
  onChange,
  onAdd,
}) {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const input = useRef(null);
  const menu = useRef(null);
  const wrapper = useRef(null);
  const id = useId();

  const trimmed = value.trim();
  const query = trimmed.toLowerCase();
  const matching = items
    .filter((item) =>
      `${item.name} ${item.brandName || ""}`.toLowerCase().includes(query),
    )
    .slice(0, 30);
  const exactMatch = items.find(
    (item) => item.name.trim().toLowerCase() === query,
  );
  const needsAdd = Boolean(trimmed) && !exactMatch;

  function choose(item) {
    setAddError("");
    onChange(item.name);
    setExpanded(false);
    setActive(-1);
    input.current?.focus();
  }

  async function handleAdd() {
    if (!trimmed || !onAdd || adding) return;
    setAdding(true);
    setAddError("");
    try {
      const created = await onAdd(trimmed);
      onChange(created?.name || trimmed);
      setExpanded(false);
      setActive(-1);
      input.current?.focus();
    } catch (error) {
      setAddError(error.message || `Unable to add to ${masterLabel}.`);
    } finally {
      setAdding(false);
    }
  }

  useEffect(() => {
    function outside(event) {
      if (
        !wrapper.current?.contains(event.target) &&
        !menu.current?.contains(event.target)
      ) {
        setExpanded(false);
      }
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);

  useLayoutEffect(() => {
    if (!expanded) return;
    function place() {
      const rect = input.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 10;
      const above = rect.top - 10;
      const upwards = below < 180 && above > below;
      setPosition({
        left: Math.max(
          8,
          Math.min(rect.left, window.innerWidth - rect.width - 8),
        ),
        width: rect.width,
        maxHeight: Math.max(80, Math.min(280, upwards ? above : below)),
        ...(upwards
          ? { bottom: window.innerHeight - rect.top + 5 }
          : { top: rect.bottom + 5 }),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [expanded]);

  useEffect(() => {
    if (active >= 0) {
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, id]);

  function keyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setExpanded(true);
      setActive((index) =>
        matching.length
          ? event.key === "ArrowDown"
            ? Math.min(index + 1, matching.length - 1)
            : Math.max(index - 1, 0)
          : -1,
      );
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      if (active >= 0 && matching[active]) choose(matching[active]);
      else setExpanded(false);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setExpanded(false);
    } else if (event.key === "Tab") {
      setExpanded(false);
    }
  }

  return (
    <div className="master-combobox-field">
      <div ref={wrapper} className="customer-combobox">
        <input
          ref={input}
          required={required}
          maxLength={120}
          disabled={disabled || adding}
          value={value}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={id}
          aria-activedescendant={
            expanded && active >= 0 ? `${id}-${active}` : undefined
          }
          onFocus={() => {
            setExpanded(true);
            setActive(-1);
          }}
          onBlur={() => {
            if (exactMatch && exactMatch.name !== value) {
              onChange(exactMatch.name);
            }
            setExpanded(false);
          }}
          onKeyDown={keyDown}
          onChange={(e) => {
            setAddError("");
            onChange(e.target.value);
            setExpanded(true);
            setActive(-1);
          }}
        />
        <button
          type="button"
          className="customer-picker-toggle"
          aria-label={`Show saved ${masterLabel}`}
          disabled={disabled || adding}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setExpanded((previous) => !previous);
            input.current?.focus();
          }}
        >
          <ChevronDown size={16} />
        </button>
        {expanded &&
          position &&
          createPortal(
            <div
              ref={menu}
              id={id}
              role="listbox"
              aria-label={`Saved ${masterLabel}`}
              className="customer-options"
              style={position}
            >
              {matching.map((item, index) => (
                <div
                  key={item.id ?? `${item.name}-${item.brandName || ""}`}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={active === index}
                  className="customer-option"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item)}
                >
                  <strong>{item.name}</strong>
                  {item.brandName ? <span>Brand: {item.brandName}</span> : null}
                </div>
              ))}
              {!matching.length && !needsAdd && (
                <div className="customer-option-empty">
                  No saved {masterLabel.toLowerCase()} entries
                </div>
              )}
              {needsAdd && onAdd && !disabled && (
                <button
                  type="button"
                  className="master-combobox-add-option"
                  disabled={adding}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleAdd}
                >
                  <Plus size={14} />
                  {adding
                    ? `Adding to ${masterLabel}…`
                    : `Add "${trimmed}" to ${masterLabel}`}
                </button>
              )}
            </div>,
            document.body,
          )}
      </div>
      {needsAdd && onAdd && !disabled && (
        <div className="master-missing-prompt" role="status">
          <span>Not in {masterLabel}.</span>
          <button
            type="button"
            className="master-missing-add-button"
            disabled={adding}
            onClick={handleAdd}
          >
            {adding ? "Adding…" : `Add "${trimmed}"`}
          </button>
        </div>
      )}
      {addError && (
        <div className="master-missing-error" role="alert">
          {addError}
        </div>
      )}
    </div>
  );
}
