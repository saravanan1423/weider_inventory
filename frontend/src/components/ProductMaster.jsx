import React, { useState } from "react";
import { Package, Plus, QrCode } from "lucide-react";
import { api } from "../lib/api";
import Field from "./Field";
import MasterCombobox, { matchesMasterItem } from "./MasterCombobox";
import Select from "./Select";
import {
  ProductQrLabel,
  QrLabelModal,
  QrLookupModal,
  getProductCode,
  productCodeForId,
} from "./ProductQrModal";

export const PRODUCT_NAMES = [
  "Load Cell",
  "Indicator",
  "Junction Box",
  "Jumbo Display",
  "Other",
];
export const CAPACITY_UNITS = ["kg", "Ton"];
export const CABLE_LENGTH_UNITS = ["m", "cm", "inch", "mm"];
export const DISPLAY_SIZE_UNITS = ["mm", "cm", "m", "inch"];
export const QUANTITY_UNITS = ["No.s", "kg", "m", "l", "box"];
export const JUNCTION_SIGNAL_TYPES = ["Digital", "Analog"];
export const JUNCTION_LOAD_CELLS = [
  "4 Load Cell",
  "6 Load Cell",
  "8 Load Cell",
  "10 Load Cell",
];
export const WARRANTY_UNITS = [
  { value: "years", label: "Years", singular: "Year" },
  { value: "months", label: "Months", singular: "Month" },
  { value: "days", label: "Days", singular: "Day" },
];
export const CLASSIFICATIONS = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
];

function unitPattern(units) {
  const ordered = [...units]
    .sort((a, b) => b.length - a.length)
    .map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return new RegExp(`^(.+?)(?:\\s+|(?<=\\d))(${ordered})$`, "i");
}

function splitUnitValue(value, units, defaultUnit) {
  const text = String(value ?? "").trim();
  if (!text) return { value: "", unit: defaultUnit };
  const match = text.match(unitPattern(units));
  if (match) {
    const matchedUnit = units.find(
      (item) => item.toLowerCase() === match[2].toLowerCase(),
    );
    return { value: match[1].trim(), unit: matchedUnit || defaultUnit };
  }
  return { value: text, unit: defaultUnit };
}

function formatUnitValue(value, unit, units, defaultUnit) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (unitPattern(units).test(text)) return text;
  return `${text} ${unit || defaultUnit}`;
}

export const blankProduct = () => ({
  productName: "",
  sNo: "",
  name: "",
  quantity: "",
  quantityValue: "",
  quantityUnit: "No.s",
  brand: "",
  model: "",
  capacity: "",
  capacityValue: "",
  capacityUnit: "kg",
  classification: "",
  cableLength: "",
  cableLengthValue: "",
  cableLengthUnit: "m",
  signalType: "",
  loadCellCount: "",
  displaySize: "",
  displaySizeValue: "",
  displaySizeUnit: "mm",
  warranty: "yes",
  coverage: "service",
  years: "",
  warrantyUnit: "years",
  remarks: "",
});

function buildProductPayload(form) {
  const isLoadCell = form.productName === "Load Cell";
  const isJunctionBox = form.productName === "Junction Box";
  const isJumboDisplay = form.productName === "Jumbo Display";
  const isOther = form.productName === "Other";
  const hasWarranty = form.warranty === "yes";
  return {
    ...(form.id ? { id: form.id, revision: form.revision } : {}),
    productName: form.productName,
    sNo: form.sNo ?? "",
    name: isOther ? (form.name ?? "") : "",
    quantity: isOther
      ? formatUnitValue(
        form.quantityValue,
        form.quantityUnit,
        QUANTITY_UNITS,
        "No.s",
      )
      : "",
    brand: isOther ? "" : (form.brand ?? ""),
    model: isJunctionBox || isOther ? "" : (form.model ?? ""),
    capacity: isLoadCell
      ? formatUnitValue(
        form.capacityValue,
        form.capacityUnit,
        CAPACITY_UNITS,
        "kg",
      )
      : "",
    classification: isLoadCell ? (form.classification ?? "") : "",
    cableLength: isLoadCell
      ? formatUnitValue(
        form.cableLengthValue,
        form.cableLengthUnit,
        CABLE_LENGTH_UNITS,
        "m",
      )
      : "",
    signalType: isJunctionBox ? (form.signalType ?? "") : "",
    loadCellCount: isJunctionBox ? (form.loadCellCount ?? "") : "",
    displaySize: isJumboDisplay
      ? formatUnitValue(
        form.displaySizeValue,
        form.displaySizeUnit,
        DISPLAY_SIZE_UNITS,
        "mm",
      )
      : "",
    warranty: form.warranty,
    coverage: hasWarranty ? form.coverage || "service" : "",
    years: hasWarranty ? String(form.years ?? "") : "",
    warrantyUnit: hasWarranty ? form.warrantyUnit || "years" : "",
    remarks: form.remarks ?? "",
  };
}

function formatWarrantySummary(product) {
  if (product.warranty !== "yes") return "No";
  const coverageLabel =
    product.coverage === "replacement" ? "Replacement" : "Service";
  const unitInfo =
    WARRANTY_UNITS.find((u) => u.value === (product.warrantyUnit || "years")) ||
    WARRANTY_UNITS[0];
  const durationLabel = product.years
    ? `${product.years} ${Number(product.years) === 1 ? unitInfo.singular : unitInfo.label}`
    : "";
  return [coverageLabel, durationLabel].filter(Boolean).join(" · ");
}

function sanitizeNumeric(value) {
  const cleaned = String(value ?? "").replace(/[^0-9.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
}

function UnitInput({
  label,
  value,
  unit,
  units,
  placeholder,
  disabled,
  numericOnly = false,
  unitLabel,
  onValueChange,
  onUnitChange,
}) {
  return (
    <Field label={label}>
      <div className="unit-input-group">
        <input
          aria-label={label}
          type="text"
          inputMode={numericOnly ? "decimal" : undefined}
          pattern={numericOnly ? "[0-9]*(\\.[0-9]+)?" : undefined}
          value={value ?? ""}
          disabled={disabled}
          placeholder={placeholder}
          maxLength={110}
          onChange={(e) =>
            onValueChange(
              numericOnly ? sanitizeNumeric(e.target.value) : e.target.value,
            )
          }
        />
        <Select
          aria-label={unitLabel}
          value={unit}
          disabled={disabled}
          onChange={(e) => onUnitChange(e.target.value)}
        >
          {units.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </div>
    </Field>
  );
}

const STANDARD_PRODUCT_TYPES = [
  "Load Cell",
  "Indicator",
  "Junction Box",
  "Jumbo Display",
];

const PRODUCT_COLUMNS = [
  {
    key: "productName",
    label: "Product Name",
    types: PRODUCT_NAMES,
    render: (product) => (
      <span className="product-type-badge">{product.productName}</span>
    ),
  },
  {
    key: "sNo",
    label: "S.No",
    types: PRODUCT_NAMES,
    render: (product) => product.sNo || "—",
  },
  {
    key: "name",
    label: "Name",
    types: ["Other"],
    render: (product) => <strong>{product.name || "—"}</strong>,
  },
  {
    key: "quantity",
    label: "Quantity",
    types: ["Other"],
    render: (product) => product.quantity || "—",
  },
  {
    key: "brand",
    label: "Brand",
    types: STANDARD_PRODUCT_TYPES,
    render: (product) => <strong>{product.brand}</strong>,
  },
  {
    key: "model",
    label: "Model",
    types: ["Load Cell", "Indicator", "Jumbo Display"],
    render: (product) => product.model || "—",
  },
  {
    key: "capacity",
    label: "Capacity",
    types: ["Load Cell"],
    render: (product) =>
      product.productName === "Load Cell" ? product.capacity || "—" : "—",
  },
  {
    key: "classification",
    label: "Classification",
    types: ["Load Cell"],
    render: (product) =>
      product.productName === "Load Cell"
        ? product.classification || "—"
        : "—",
  },
  {
    key: "cableLength",
    label: "Cable Length",
    types: ["Load Cell"],
    render: (product) =>
      product.productName === "Load Cell" ? product.cableLength || "—" : "—",
  },
  {
    key: "signalType",
    label: "Type",
    types: ["Junction Box"],
    render: (product) =>
      product.productName === "Junction Box" ? product.signalType || "—" : "—",
  },
  {
    key: "loadCellCount",
    label: "Load Cells",
    types: ["Junction Box"],
    render: (product) =>
      product.productName === "Junction Box"
        ? product.loadCellCount || "—"
        : "—",
  },
  {
    key: "displaySize",
    label: "Display Size",
    types: ["Jumbo Display"],
    render: (product) =>
      product.productName === "Jumbo Display"
        ? product.displaySize || "—"
        : "—",
  },
  {
    key: "warranty",
    label: "Warranty",
    types: PRODUCT_NAMES,
    render: (product) => formatWarrantySummary(product),
  },
  {
    key: "remarks",
    label: "Remarks",
    types: PRODUCT_NAMES,
    render: (product) => product.remarks || "—",
  },
  {
    key: "productCode",
    label: "Unique No.",
    types: PRODUCT_NAMES,
    render: (product) => (
      <span className="product-code-badge">
        {getProductCode(product) || "—"}
      </span>
    ),
  },
];

export default function ProductMaster({
  products,
  brands = [],
  models = [],
  admin,
  refresh,
  onAddBrand,
  onAddModel,
  editing: controlledEditing,
  onEditingChange,
}) {
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState(PRODUCT_NAMES[0]);
  const [localEditing, setLocalEditing] = useState(undefined);
  const editing = onEditingChange ? controlledEditing : localEditing;
  const setEditing = onEditingChange || setLocalEditing;
  const [form, setForm] = useState(blankProduct);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [qrLabel, setQrLabel] = useState(null);
  const [showLookup, setShowLookup] = useState(false);

  const nextPreviewCode = productCodeForId(
    products.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1,
  );

  function add() {
    setQrLabel(null);
    setShowLookup(false);
    setEditing(null);
    setForm({
      ...blankProduct(),
      productName: selectedType,
    });
    setError("");
  }

  function openProductForm(product) {
    const parsedCapacity = splitUnitValue(
      product.capacity,
      CAPACITY_UNITS,
      "kg",
    );
    const parsedCableLength = splitUnitValue(
      product.cableLength,
      CABLE_LENGTH_UNITS,
      "m",
    );
    const parsedDisplaySize = splitUnitValue(
      product.displaySize,
      DISPLAY_SIZE_UNITS,
      "mm",
    );
    const parsedQuantity = splitUnitValue(
      product.quantity,
      QUANTITY_UNITS,
      "No.s",
    );
    setQrLabel(null);
    setShowLookup(false);
    setEditing(product.id);
    setForm({
      ...blankProduct(),
      ...product,
      warrantyUnit: product.warrantyUnit || "years",
      capacityValue: parsedCapacity.value,
      capacityUnit: parsedCapacity.unit,
      cableLengthValue: parsedCableLength.value,
      cableLengthUnit: parsedCableLength.unit,
      displaySizeValue: parsedDisplaySize.value,
      displaySizeUnit: parsedDisplaySize.unit,
      quantityValue: parsedQuantity.value,
      quantityUnit: parsedQuantity.unit,
    });
    setError("");
  }

  function updateField(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const brandQuery = (form.brand || "").trim().toLowerCase();
  const availableModels = brandQuery
    ? models.filter(
      (item) =>
        !item.brandName ||
        item.brandName.trim().toLowerCase() === brandQuery,
    )
    : models;

  async function save(event) {
    event.preventDefault();
    const isOther = form.productName === "Other";
    if (!isOther && !matchesMasterItem(form.brand, brands)) {
      setError("Select a brand from Brand Master or add it first.");
      return;
    }
    if (
      !isOther &&
      form.productName !== "Junction Box" &&
      !matchesMasterItem(form.model, availableModels)
    ) {
      setError("Select a model from Model Master or add it first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await api(editing ? `/products/${editing}` : "/products", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(buildProductPayload(form)),
      });
      await refresh();
      setEditing(undefined);
      if (!editing && saved) {
        const savedCode = getProductCode(saved);
        if (savedCode) {
          setQrLabel({
            product: saved,
            title: "Product QR Code Generated",
            notice: `Unique number ${savedCode} generated with 2 cm x 2.5 cm QR label.`,
          });
        }
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const readOnly = busy || Boolean(editing && !admin);
  const matches = products.filter(
    (product) =>
      product.productName === selectedType &&
      `${product.productName} ${getProductCode(product)} ${product.sNo} ${product.name || ""} ${product.quantity || ""} ${product.brand} ${product.model} ${product.capacity} ${product.classification} ${product.cableLength} ${product.signalType} ${product.loadCellCount} ${product.displaySize} ${product.remarks}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const visibleColumns = PRODUCT_COLUMNS.filter((column) =>
    column.types.includes(selectedType),
  );

  if (editing !== undefined) {
    const isLoadCell = form.productName === "Load Cell";
    const isJunctionBox = form.productName === "Junction Box";
    const isJumboDisplay = form.productName === "Jumbo Display";
    const isOther = form.productName === "Other";
    const hasProductType = PRODUCT_NAMES.includes(form.productName);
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
              Back to products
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
                <Package size={21} />
              </span>
              <h3>Product details</h3>
            </div>
          </div>
          <div className="party-fields product-master-fields">
            <div className="product-qr-preview-bar">
              <div className="product-qr-preview-info">
                <span className="product-qr-preview-heading">
                  {editing ? "Unique Number" : "Auto-Generated Unique Number"}
                </span>
                <div className="product-qr-number-row">
                  <strong>
                    {editing
                      ? getProductCode(form) || "—"
                      : nextPreviewCode}
                  </strong>
                  {editing && getProductCode(form) && (
                    <button
                      type="button"
                      className="button"
                      onClick={() =>
                        setQrLabel({
                          product: form,
                          title: "Product QR Label",
                        })
                      }
                    >
                      <QrCode size={16} />
                      Print QR (2 x 2.5 cm)
                    </button>
                  )}
                </div>
              </div>
              <ProductQrLabel
                product={form}
                codeOverride={editing ? getProductCode(form) : nextPreviewCode}
              />
            </div>

            <div className="field-row product-pair-row">
              <Field label="Product Name" required>
                <Select
                  required
                  validationMessage="Please select a product name."
                  aria-label="Product Name"
                  value={form.productName || ""}
                  disabled={readOnly}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((previous) => ({
                      ...previous,
                      productName: nextName,
                      ...(nextName !== "Load Cell"
                        ? {
                          capacity: "",
                          capacityValue: "",
                          capacityUnit: "kg",
                          classification: "",
                          cableLength: "",
                          cableLengthValue: "",
                          cableLengthUnit: "m",
                        }
                        : {}),
                      ...(nextName === "Junction Box"
                        ? { model: "" }
                        : { signalType: "", loadCellCount: "" }),
                      ...(nextName !== "Jumbo Display"
                        ? {
                          displaySize: "",
                          displaySizeValue: "",
                          displaySizeUnit: "mm",
                        }
                        : {}),
                      ...(nextName !== "Other"
                        ? {
                          name: "",
                          quantity: "",
                          quantityValue: "",
                          quantityUnit: "No.s",
                        }
                        : {
                          brand: "",
                          model: "",
                        }),
                    }));
                  }}
                >
                  <option value="">Select product name</option>
                  {PRODUCT_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="S.No"
                value={form.sNo ?? ""}
                disabled={readOnly}
                placeholder="Serial number / S.No"
                maxLength={64}
                onChange={(e) => updateField("sNo", e.target.value)}
              />
            </div>

            {hasProductType && isOther && (
              <div className="field-row product-pair-row">
                <Field
                  label="Name"
                  required
                  value={form.name ?? ""}
                  disabled={readOnly}
                  placeholder="Product name"
                  maxLength={120}
                  onChange={(e) => updateField("name", e.target.value)}
                />
                <UnitInput
                  label="Quantity"
                  numericOnly
                  value={form.quantityValue}
                  unit={form.quantityUnit || "No.s"}
                  units={QUANTITY_UNITS}
                  placeholder="e.g. 10"
                  disabled={readOnly}
                  unitLabel="Quantity unit"
                  onValueChange={(value) => updateField("quantityValue", value)}
                  onUnitChange={(unit) => updateField("quantityUnit", unit)}
                />
              </div>
            )}

            {hasProductType && !isOther && (
              <>
                <div className="field-row product-pair-row">
                  <Field label="Brand" required>
                    <MasterCombobox
                      required
                      ariaLabel="Brand"
                      placeholder="Brand name"
                      masterLabel="Brand Master"
                      value={form.brand ?? ""}
                      items={brands}
                      disabled={readOnly}
                      onChange={(value) => updateField("brand", value)}
                      onAdd={onAddBrand}
                    />
                  </Field>
                  {isJunctionBox ? (
                    <Field label="Digital / Analog">
                      <Select
                        aria-label="Digital / Analog"
                        value={form.signalType || ""}
                        disabled={readOnly}
                        onChange={(e) =>
                          updateField("signalType", e.target.value)
                        }
                      >
                        <option value="">Select Digital / Analog</option>
                        {JUNCTION_SIGNAL_TYPES.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : (
                    <Field label="Model" required>
                      <MasterCombobox
                        required
                        ariaLabel="Model"
                        placeholder="Model name"
                        masterLabel="Model Master"
                        value={form.model ?? ""}
                        items={availableModels}
                        disabled={readOnly}
                        onChange={(value) => updateField("model", value)}
                        onAdd={
                          onAddModel
                            ? (name) => onAddModel(name, form.brand || "")
                            : undefined
                        }
                      />
                    </Field>
                  )}
                </div>

                {isJunctionBox && (
                  <div className="field-row product-pair-row">
                    <Field label="No. of Load Cells">
                      <Select
                        aria-label="No. of Load Cells"
                        value={form.loadCellCount || ""}
                        disabled={readOnly}
                        onChange={(e) =>
                          updateField("loadCellCount", e.target.value)
                        }
                      >
                        <option value="">Select load cells</option>
                        {JUNCTION_LOAD_CELLS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                )}

                {isJumboDisplay && (
                  <div className="field-row product-pair-row">
                    <UnitInput
                      label="Display Size"
                      value={form.displaySizeValue}
                      unit={form.displaySizeUnit || "mm"}
                      units={DISPLAY_SIZE_UNITS}
                      placeholder="e.g. 100"
                      disabled={readOnly}
                      unitLabel="Display size unit"
                      onValueChange={(value) =>
                        updateField("displaySizeValue", value)
                      }
                      onUnitChange={(unit) =>
                        updateField("displaySizeUnit", unit)
                      }
                    />
                  </div>
                )}

                {isLoadCell && (
                  <>
                    <div className="field-row product-pair-row">
                      <UnitInput
                        label="Capacity"
                        numericOnly
                        value={form.capacityValue}
                        unit={form.capacityUnit || "kg"}
                        units={CAPACITY_UNITS}
                        placeholder="e.g. 500"
                        disabled={readOnly}
                        unitLabel="Capacity unit"
                        onValueChange={(value) =>
                          updateField("capacityValue", value)
                        }
                        onUnitChange={(unit) =>
                          updateField("capacityUnit", unit)
                        }
                      />
                      <Field label="Classification">
                        <Select
                          aria-label="Classification"
                          value={form.classification || ""}
                          disabled={readOnly}
                          onChange={(e) =>
                            updateField("classification", e.target.value)
                          }
                        >
                          <option value="">Select classification</option>
                          {CLASSIFICATIONS.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <div className="field-row product-pair-row">
                      <UnitInput
                        label="Cable Length"
                        numericOnly
                        value={form.cableLengthValue}
                        unit={form.cableLengthUnit || "m"}
                        units={CABLE_LENGTH_UNITS}
                        placeholder="e.g. 5"
                        disabled={readOnly}
                        unitLabel="Cable length unit"
                        onValueChange={(value) =>
                          updateField("cableLengthValue", value)
                        }
                        onUnitChange={(unit) =>
                          updateField("cableLengthUnit", unit)
                        }
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {hasProductType && (
              <>
                <div className="product-warranty-group">
                  <div className="radio-line">
                    <span>
                      Warranty <b className="required">*</b>
                    </span>
                    {["yes", "no"].map((option) => (
                      <label key={option}>
                        <input
                          type="radio"
                          name="product-warranty"
                          value={option}
                          checked={form.warranty === option}
                          disabled={readOnly}
                          onChange={() => updateField("warranty", option)}
                        />
                        {option === "yes" ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                  {form.warranty === "yes" && (
                    <div className="field-row warranty-detail">
                      <Field label="Service / Replacement" required>
                        <Select
                          required
                          aria-label="Warranty coverage"
                          value={form.coverage || "service"}
                          disabled={readOnly}
                          onChange={(e) =>
                            updateField("coverage", e.target.value)
                          }
                        >
                          <option value="service">Service</option>
                          <option value="replacement">Replacement</option>
                        </Select>
                      </Field>
                      <Field label="Duration" required>
                        <div className="unit-input-group">
                          <input
                            required
                            aria-label="Warranty duration"
                            type="number"
                            min="0.1"
                            max={
                              form.warrantyUnit === "days"
                                ? "36500"
                                : form.warrantyUnit === "months"
                                  ? "1200"
                                  : "100"
                            }
                            step="any"
                            placeholder="e.g. 1"
                            value={form.years ?? ""}
                            disabled={readOnly}
                            onChange={(e) =>
                              updateField("years", e.target.value)
                            }
                          />
                          <Select
                            aria-label="Warranty unit"
                            value={form.warrantyUnit || "years"}
                            disabled={readOnly}
                            onChange={(e) =>
                              updateField("warrantyUnit", e.target.value)
                            }
                          >
                            {WARRANTY_UNITS.map((unit) => (
                              <option key={unit.value} value={unit.value}>
                                {unit.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </Field>
                    </div>
                  )}
                </div>

                <Field label="Remarks">
                  <textarea
                    aria-label="Remarks"
                    rows={3}
                    maxLength={1000}
                    placeholder="Optional remarks"
                    value={form.remarks ?? ""}
                    disabled={readOnly}
                    onChange={(e) => updateField("remarks", e.target.value)}
                  />
                </Field>
              </>
            )}
          </div>
        </section>

        {(!editing || admin) && (
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save product"}
          </button>
        )}
        {qrLabel && (
          <QrLabelModal
            product={qrLabel.product}
            title={qrLabel.title}
            notice={qrLabel.notice}
            onClose={() => setQrLabel(null)}
          />
        )}
      </form>
    );
  }

  return (
    <section className="card customer-master-card product-master-card">
      <div className="product-type-controls">
        <div
          className="approval-tabs"
          role="tablist"
          aria-label="Filter by product type"
        >
          {PRODUCT_NAMES.map((type) => {
            const count = products.filter(
              (p) => p.productName === type,
            ).length;
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={selectedType === type}
                onClick={() => setSelectedType(type)}
              >
                {type}
                <span>{count}</span>
              </button>
            );
          })}
        </div>
        <div className="product-search-actions">
          <div className="customer-master-search">
            <input
              aria-label="Search products"
              placeholder="Search product, unique no., S.No, brand, model or specifications"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button className="button primary" onClick={add}>
            <Plus size={16} />
            New product
          </button>
          <button
            type="button"
            className="button"
            onClick={() => setShowLookup(true)}
          >
            <QrCode size={16} />
            Scan / Lookup QR
          </button>
        </div>
      </div>
      <div className="table-scroll">
        <table className="saved-table">
          <thead>
            <tr>
              {visibleColumns.map((column) => (
                <th key={column.key}>{column.label}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {matches.map((product) => (
              <tr key={product.id}>
                {visibleColumns.map((column) => (
                  <td key={column.key}>{column.render(product)}</td>
                ))}
                <td>
                  <div className="product-row-actions">
                    <button
                      className="button"
                      onClick={() => openProductForm(product)}
                    >
                      {admin ? "Edit" : "View"}
                    </button>
                    <button
                      type="button"
                      className="button"
                      aria-label={`View QR for ${getProductCode(product) || product.productName}`}
                      onClick={() =>
                        setQrLabel({
                          product,
                          title: "Product QR Label",
                        })
                      }
                    >
                      <QrCode size={15} />
                      QR
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && (
        <div className="empty">
          {products.some((p) => p.productName === selectedType)
            ? "No matching products."
            : `No ${selectedType} products saved yet.`}
        </div>
      )}
      {showLookup && (
        <QrLookupModal
          products={products}
          onClose={() => setShowLookup(false)}
          onOpenProduct={(product) => {
            setSelectedType(product.productName || PRODUCT_NAMES[0]);
            openProductForm(product);
          }}
          onShowQrLabel={(product) => {
            setShowLookup(false);
            setQrLabel({
              product,
              title: "Product QR Label",
            });
          }}
        />
      )}
      {qrLabel && (
        <QrLabelModal
          product={qrLabel.product}
          title={qrLabel.title}
          notice={qrLabel.notice}
          onClose={() => setQrLabel(null)}
        />
      )}
    </section>
  );
}
