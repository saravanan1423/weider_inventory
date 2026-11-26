import React, { useState } from "react";
import { Plus, UserRound } from "lucide-react";
import { api } from "../lib/api";
import { party } from "../lib/quotation";
import PartyForm from "./PartyForm";

export default function CustomerMaster({ customers, admin, refresh }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(party);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function add() {
    setEditing(null);
    setForm(party());
    setError("");
    setNotice("");
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(editing ? `/customers/${editing}` : "/customers", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      await refresh();
      setEditing(undefined);
      setNotice("Customer saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const matches = customers.filter((c) =>
    `${c.name} ${c.phone} ${c.gst} ${c.city}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  if (editing !== undefined)
    return (
      <form className="customer-master-form" onSubmit={save}>
        <div className="customer-master-toolbar">
          <h2>
            {editing
              ? admin
                ? "Edit customer"
                : "Customer details"
              : "New customer"}
          </h2>
          <button
            className="button"
            type="button"
            disabled={busy}
            onClick={() => setEditing(undefined)}
          >
            Back to customers
          </button>
        </div>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <PartyForm
          title="Customer details"
          icon={UserRound}
          value={form}
          onChange={setForm}
          disabled={busy || Boolean(editing && !admin)}
        />
        {(!editing || admin) && (
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save customer"}
          </button>
        )}
      </form>
    );
  return (
    <section className="card customer-master-card">
      <div className="customer-master-toolbar">
        <div>
          <h2>Customer Master</h2>
          <span>
            {customers.length} saved customer{customers.length === 1 ? "" : "s"}
          </span>
        </div>
        <button className="button primary" onClick={add}>
          <Plus size={16} />
          New customer
        </button>
      </div>
      {notice && (
        <p className="customer-master-notice" role="status">
          {notice}
        </p>
      )}
      <div className="customer-master-search">
        <input
          aria-label="Search customers"
          placeholder="Search name, contact number or GST"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="table-scroll">
        <table className="saved-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Location</th>
              <th>GST number</th>
              <th>Contact</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {matches.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <strong>{customer.name}</strong>
                  <small className="workflow-subtext">
                    {customer.contactName}
                  </small>
                </td>
                <td>
                  {[customer.city, customer.district, customer.state]
                    .filter(Boolean)
                    .join(", ")}
                </td>
                <td>{customer.gst || "—"}</td>
                <td>
                  {customer.phone}
                  <small className="workflow-subtext">{customer.email}</small>
                </td>
                <td>
                  <button
                    className="button"
                    onClick={() => {
                      setEditing(customer.id);
                      setForm(customer);
                      setError("");
                    }}
                  >
                    {admin ? "Edit" : "View"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && (
        <div className="empty">
          {customers.length
            ? "No matching customers."
            : "No customers saved yet."}
        </div>
      )}
    </section>
  );
}
