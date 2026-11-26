import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export default function CustomerNameInput({
  value,
  customers = [],
  onChange,
  onSelect,
  disabled,
}) {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState(null);
  const input = useRef(null),
    menu = useRef(null),
    wrapper = useRef(null);
  const id = useId();
  const query = value.trim().toLowerCase();
  const matching = customers
    .filter((c) =>
      `${c.name} ${c.phone} ${c.gst}`.toLowerCase().includes(query),
    )
    .slice(0, 20);
  function choose(customer) {
    onSelect(customer);
    setExpanded(false);
    setActive(-1);
    input.current?.focus();
  }
  useEffect(() => {
    function outside(event) {
      if (
        !wrapper.current?.contains(event.target) &&
        !menu.current?.contains(event.target)
      )
        setExpanded(false);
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
    if (active >= 0)
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView?.({ block: "nearest" });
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
    } else if (event.key === "Tab") setExpanded(false);
  }
  return (
    <div ref={wrapper} className="customer-combobox">
      <input
        ref={input}
        required
        maxLength={200}
        disabled={disabled}
        value={value}
        placeholder="Company or customer name"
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
        onBlur={() => setExpanded(false)}
        onKeyDown={keyDown}
        onChange={(e) => {
          onChange(e.target.value);
          setExpanded(true);
          setActive(-1);
        }}
      />
      <button
        type="button"
        className="customer-picker-toggle"
        aria-label="Show saved customers"
        disabled={disabled}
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
            aria-label="Saved customers"
            className="customer-options"
            style={position}
          >
            {matching.map((customer, index) => (
              <div
                key={customer.id}
                id={`${id}-${index}`}
                role="option"
                aria-selected={active === index}
                className="customer-option"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(customer)}
              >
                <strong>{customer.name}</strong>
                <span>
                  {[customer.city, customer.state, customer.phone]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            ))}
            {!matching.length && (
              <div className="customer-option-empty">
                {query ? "New customer" : "No saved customers"}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
