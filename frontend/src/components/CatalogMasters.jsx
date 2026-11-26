import React, { useState } from "react";
import { Layers, Plus, Tag } from "lucide-react";
import { api } from "../lib/api";
import Field from "./Field";
import Select from "./Select";

function MasterListShell({
  title,
  countLabel,
  newButtonLabel,
  searchPlaceholder,
  searchAriaLabel,
  search,
  onSearchChange,
  notice,
  onNew,
  children,
  emptyMessage,
  hasMatches,
}) {
  return (
    <section className="card customer-master-card">
      <div className="customer-master-toolbar">
        <div>
          <h2>{title}</h2>
          <span>{countLabel}</span>
        </div>
        <button className="button primary" onClick={onNew}>
          <Plus size={16} />
          {newButtonLabel}
        </button>
      </div>
      {notice && (
        <p className="customer-master-notice" role="status">
          {notice}
        </p>
      )}
      <div className="customer-master-search">
        <input
          aria-label={searchAriaLabel}
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      <div className="table-scroll">{children}</div>
      {!hasMatches && <div className="empty">{emptyMessage}</div>}
    </section>
  );
}

export function BrandMaster({
  brands,
  admin,
  refresh,
  editing: controlledEditing,
  onEditingChange,
}) {
  const [search, setSearch] = useState("");
  const [localEditing, setLocalEditing] = useState(undefined);
  const editing = onEditingChange ? controlledEditing : localEditing;
  const setEditing = onEditingChange || setLocalEditing;
  const [form, setForm] = useState({ name: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function add() {
    setEditing(null);
    setForm({ name: "" });
    setError("");
    setNotice("");
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(editing ? `/brands/${editing}` : "/brands", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      await refresh();
      setEditing(undefined);
      setNotice("Brand saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const readOnly = busy || Boolean(editing && !admin);
  const matches = brands.filter((brand) =>
    brand.name.toLowerCase().includes(search.toLowerCase()),
  );

  if (editing !== undefined) {
    return (
      <form className="customer-master-form" onSubmit={save}>
        {!onEditingChange && (
          <div className="customer-master-toolbar product-master-form-actions">
            <button
              className="button"
              type="button"
              disabled={busy}
              onClick={() => setEditing(undefined)}
            >
              Back to brands
            </button>
          </div>
        )}
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <section className="card party-card">
          <div className="section-title">
            <div>
              <span className="section-icon">
                <Tag size={21} />
              </span>
              <h3>Brand details</h3>
            </div>
          </div>
          <div className="party-fields product-master-fields">
            <Field
              label="Brand Name"
              required
              value={form.name ?? ""}
              disabled={readOnly}
              placeholder="Brand name"
              maxLength={120}
              onChange={(e) =>
                setForm((previous) => ({ ...previous, name: e.target.value }))
              }
            />
          </div>
        </section>
        {(!editing || admin) && (
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save brand"}
          </button>
        )}
      </form>
    );
  }

  return (
    <MasterListShell
      title="Brand Master"
      countLabel={`${brands.length} saved brand${brands.length === 1 ? "" : "s"}`}
      newButtonLabel="New brand"
      searchPlaceholder="Search brand name"
      searchAriaLabel="Search brands"
      search={search}
      onSearchChange={setSearch}
      notice={notice}
      onNew={add}
      hasMatches={matches.length > 0}
      emptyMessage={
        brands.length ? "No matching brands." : "No brands saved yet."
      }
    >
      <table className="saved-table">
        <thead>
          <tr>
            <th>Brand Name</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {matches.map((brand) => (
            <tr key={brand.id}>
              <td>
                <strong>{brand.name}</strong>
              </td>
              <td>
                <button
                  className="button"
                  onClick={() => {
                    setEditing(brand.id);
                    setForm(brand);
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
    </MasterListShell>
  );
}

export function ModelMaster({
  models,
  brands = [],
  admin,
  refresh,
  editing: controlledEditing,
  onEditingChange,
}) {
  const [search, setSearch] = useState("");
  const [localEditing, setLocalEditing] = useState(undefined);
  const editing = onEditingChange ? controlledEditing : localEditing;
  const setEditing = onEditingChange || setLocalEditing;
  const [form, setForm] = useState({ name: "", brandName: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function add() {
    setEditing(null);
    setForm({ name: "", brandName: "" });
    setError("");
    setNotice("");
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(editing ? `/models/${editing}` : "/models", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      await refresh();
      setEditing(undefined);
      setNotice("Model saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const readOnly = busy || Boolean(editing && !admin);
  const matches = models.filter((model) =>
    `${model.name} ${model.brandName || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  if (editing !== undefined) {
    return (
      <form className="customer-master-form" onSubmit={save}>
        {!onEditingChange && (
          <div className="customer-master-toolbar product-master-form-actions">
            <button
              className="button"
              type="button"
              disabled={busy}
              onClick={() => setEditing(undefined)}
            >
              Back to models
            </button>
          </div>
        )}
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <section className="card party-card">
          <div className="section-title">
            <div>
              <span className="section-icon">
                <Layers size={21} />
              </span>
              <h3>Model details</h3>
            </div>
          </div>
          <div className="party-fields product-master-fields">
            <div className="field-row product-pair-row">
              <Field label="Brand">
                <Select
                  aria-label="Model brand"
                  value={form.brandName || ""}
                  disabled={readOnly}
                  onChange={(e) =>
                    setForm((previous) => ({
                      ...previous,
                      brandName: e.target.value,
                    }))
                  }
                >
                  <option value="">All / General</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.name}>
                      {brand.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Model Name"
                required
                value={form.name ?? ""}
                disabled={readOnly}
                placeholder="Model name"
                maxLength={120}
                onChange={(e) =>
                  setForm((previous) => ({ ...previous, name: e.target.value }))
                }
              />
            </div>
          </div>
        </section>
        {(!editing || admin) && (
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save model"}
          </button>
        )}
      </form>
    );
  }

  return (
    <MasterListShell
      title="Model Master"
      countLabel={`${models.length} saved model${models.length === 1 ? "" : "s"}`}
      newButtonLabel="New model"
      searchPlaceholder="Search model or brand name"
      searchAriaLabel="Search models"
      search={search}
      onSearchChange={setSearch}
      notice={notice}
      onNew={add}
      hasMatches={matches.length > 0}
      emptyMessage={
        models.length ? "No matching models." : "No models saved yet."
      }
    >
      <table className="saved-table">
        <thead>
          <tr>
            <th>Model Name</th>
            <th>Brand</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {matches.map((model) => (
            <tr key={model.id}>
              <td>
                <strong>{model.name}</strong>
              </td>
              <td>{model.brandName || "General"}</td>
              <td>
                <button
                  className="button"
                  onClick={() => {
                    setEditing(model.id);
                    setForm(model);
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
    </MasterListShell>
  );
}
