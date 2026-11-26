import React, { useEffect, useRef, useState } from "react";
import { FileText, ChevronLeft, ChevronRight, X } from "lucide-react";
import { currency } from "../lib/quotation";

export default function ApprovalPopup({
  requests,
  open,
  approve,
  reject,
  busy,
  error,
  onClose,
}) {
  const dialog = useRef(null);
  const close = useRef(null);
  const [selection, setSelection] = useState({ id: requests[0]?.id, index: 0 });
  const selectedIndex = requests.findIndex((q) => q.id === selection.id);
  const index =
    selectedIndex >= 0
      ? selectedIndex
      : Math.max(0, Math.min(selection.index, requests.length - 1));
  const current = requests[index];
  useEffect(() => {
    if (current && current.id !== selection.id)
      setSelection({ id: current.id, index });
  }, [current?.id, index, selection.id]);
  function navigate(nextIndex) {
    if (!busy && requests[nextIndex])
      setSelection({ id: requests[nextIndex].id, index: nextIndex });
  }
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  function onKeyDown(event) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onClose();
    }
    if (event.key !== "Tab") return;
    const controls = [
      ...dialog.current.querySelectorAll(
        'button:not(:disabled), summary, [href], input:not(:disabled), [tabindex="0"]',
      ),
    ];
    const first = controls[0],
      last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
  return (
    <div className="approval-popup-backdrop">
      <section
        ref={dialog}
        className="approval-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-popup-title"
        aria-describedby="approval-popup-description"
        onKeyDown={onKeyDown}
      >
        <header className="approval-popup-heading">
          <div>
            <h2 id="approval-popup-title">
              <FileText size={20} />
              {current?.number}
              <span className="approval-popup-count">{requests.length}</span>
            </h2>
            <p id="approval-popup-description">Pending approval</p>
          </div>
          <button
            ref={close}
            type="button"
            className="icon-button"
            aria-label="Close pending approvals"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <div className="approval-popup-list">
          {(current ? [current] : []).map((q) => {
            const products = q.products || [];
            const productRows = (rows) =>
              rows.map((p, index) => (
                <li key={index}>
                  <span className="approval-product-name">{p.name}</span>
                  <span className="approval-product-price">
                    {p.quantity} × {currency(p.price)}
                  </span>
                </li>
              ));
            return (
              <article
                className="approval-request-card"
                key={q.id}
                aria-label={`Approval request ${q.number}`}
              >
                <div className="approval-request-top">
                  <div className="approval-request-identity">
                    <h3>{q.customer}</h3>
                    <p>
                      Requested by <strong>{q.requestedBy}</strong>
                    </p>
                  </div>
                  <div className="approval-request-total">
                    <span>Quotation total</span>
                    <strong>{currency(q.total)}</strong>
                  </div>
                </div>
                <ul
                  className="approval-product-list"
                  aria-label="Products and unit prices"
                >
                  {productRows(products.slice(0, 2))}
                </ul>
                {products.length > 2 && (
                  <details className="approval-more-products">
                    <summary>
                      View {products.length - 2} more product
                      {products.length > 3 ? "s" : ""}
                    </summary>
                    <ul className="approval-product-list">
                      {productRows(products.slice(2))}
                    </ul>
                  </details>
                )}
                <div className="approval-request-actions">
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => open(q.id, true)}
                  >
                    Review / Edit
                  </button>
                  <div>
                    {reject && (
                      <button
                        className="button reject-button"
                        disabled={busy}
                        onClick={() => reject(q)}
                      >
                        Reject
                      </button>
                    )}
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => approve(q)}
                    >
                      Approve
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <footer>
          <div
            className="approval-popup-navigation"
            role="group"
            aria-label="Browse pending approvals"
          >
            <button
              className="button"
              type="button"
              aria-label="Previous approval request"
              disabled={busy || index === 0}
              onClick={() => navigate(index - 1)}
            >
              <ChevronLeft size={16} />
              Previous
            </button>
            <span aria-live="polite" aria-atomic="true">
              {requests.length ? index + 1 : 0} of {requests.length}
            </span>
            <button
              className="button"
              type="button"
              aria-label="Next approval request"
              disabled={busy || index >= requests.length - 1}
              onClick={() => navigate(index + 1)}
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            className="button"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Review later
          </button>
        </footer>
      </section>
    </div>
  );
}
