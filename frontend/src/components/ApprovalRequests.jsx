import React from "react";
import { currency } from "../lib/quotation";

export default function ApprovalRequests({
  requests,
  open,
  approve,
  reject,
  preview,
  busy,
  allowDecisions = true,
  title = "Quotation approval requests",
  showStatus = false,
}) {
  return (
    <section className="card workflow-card">
      <div className="section-title">
        <h2>{title}</h2>
        <span>
          {requests.length} quotation{requests.length === 1 ? "" : "s"}
        </span>
      </div>
      {!requests.length ? (
        <div className="empty">No quotations in this status.</div>
      ) : (
        <div className="table-scroll">
          <table className="saved-table">
            <thead>
              <tr>
                <th>Quotation / Requested by</th>
                <th>Customer</th>
                <th>Products / Unit price</th>
                <th className="align-right">Total</th>
                {showStatus && <th>Status</th>}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((q) => (
                <tr key={q.id}>
                  <td>
                    <strong>{q.number}</strong>
                    <small className="workflow-subtext">{q.requestedBy}</small>
                  </td>
                  <td>{q.customer}</td>
                  <td>
                    {(q.products || []).map((p, i) => (
                      <div key={i}>
                        {p.name}{" "}
                        <span className="workflow-subtext">
                          {p.quantity} × {currency(p.price)}
                        </span>
                      </div>
                    ))}
                  </td>
                  <td className="align-right">{currency(q.total)}</td>
                  {showStatus && (
                    <td>
                      <span
                        className={`workflow-status ${q.status || "pending"}`}
                      >
                        {q.status === "approved"
                          ? "Approved"
                          : q.status === "rejected"
                            ? "Rejected"
                            : "Pending"}
                      </span>
                    </td>
                  )}
                  <td>
                    <div className="workflow-actions">
                      <button
                        className="button"
                        disabled={busy}
                        onClick={() => open(q.id, true)}
                      >
                        Review / Edit
                      </button>
                      {allowDecisions &&
                        (!q.status || q.status === "pending") && (
                          <>
                            <button
                              className="button primary"
                              disabled={busy}
                              onClick={() => approve(q)}
                            >
                              Approve
                            </button>
                            {reject && (
                              <button
                                className="button reject-button"
                                disabled={busy}
                                onClick={() => reject(q)}
                              >
                                Reject
                              </button>
                            )}
                          </>
                        )}
                      {preview && q.status === "approved" && (
                        <button
                          className="button"
                          disabled={busy}
                          onClick={() => preview(q)}
                        >
                          Preview / PDF
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
