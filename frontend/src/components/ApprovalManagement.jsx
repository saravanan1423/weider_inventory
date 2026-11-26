import React, { useState } from "react";
import ApprovalRequests from "./ApprovalRequests";

const tabs = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];
export default function ApprovalManagement({
  quotes,
  admin,
  open,
  approve,
  reject,
  preview,
  busy,
}) {
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const matching = quotes.filter(
    (q) =>
      (q.status || "pending") === status &&
      `${q.number} ${q.customer} ${q.requestedBy || ""} ${(q.products || []).map((p) => p.name).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="approval-management">
      <div className="approval-screen-controls">
        <div
          className="approval-tabs"
          role="tablist"
          aria-label="Quotation approval status"
        >
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              id={`approval-tab-${tab.value}`}
              aria-selected={status === tab.value}
              aria-controls="approval-results"
              onClick={() => setStatus(tab.value)}
            >
              {tab.label}
              <span>
                {
                  quotes.filter((q) => (q.status || "pending") === tab.value)
                    .length
                }
              </span>
            </button>
          ))}
        </div>
        <input
          className="approval-search"
          aria-label="Search approval quotations"
          placeholder="Search quotation, customer or product"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div
        role="tabpanel"
        id="approval-results"
        aria-labelledby={`approval-tab-${status}`}
      >
        <ApprovalRequests
          requests={matching}
          title={`${tabs.find((t) => t.value === status).label} quotations`}
          showStatus
          allowDecisions={admin}
          open={open}
          approve={approve}
          reject={reject}
          preview={preview}
          busy={busy}
        />
      </div>
    </div>
  );
}
