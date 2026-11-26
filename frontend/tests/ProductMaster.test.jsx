// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import ProductMaster from "../src/components/ProductMaster";
import App from "../src/App";
import { api } from "../src/lib/api";

vi.mock("../src/lib/api", () => ({ api: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;

afterEach(() => {
  if (root) act(() => root.unmount());
  host?.remove();
  document.body.innerHTML = "";
  vi.mocked(api).mockReset();
});

function mount(content) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(content));
  return host;
}

function setInput(element, value) {
  act(() => {
    const prototype =
      element.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(
      element,
      value,
    );
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function chooseSelect(label, optionText) {
  const trigger = host.querySelector(`[aria-label="${label}"]`);
  act(() => trigger.click());
  const option = [...document.querySelectorAll('[role="option"]')].find(
    (item) => item.textContent.trim() === optionText,
  );
  expect(option).toBeDefined();
  act(() => option.click());
}

const DEFAULT_BRANDS = [
  { id: 1, name: "Zemic", revision: 1 },
  { id: 2, name: "Yaohua", revision: 1 },
  { id: 3, name: "Laumas", revision: 1 },
  { id: 4, name: "Weider", revision: 1 },
  { id: 5, name: "Keli", revision: 1 },
];

const DEFAULT_MODELS = [
  { id: 1, name: "HM9B", brandName: "Zemic", revision: 1 },
  { id: 2, name: "XK3190-A12E", brandName: "Yaohua", revision: 1 },
  { id: 3, name: "W100", brandName: "Laumas", revision: 1 },
  { id: 4, name: "JD-4", brandName: "Weider", revision: 1 },
  { id: 5, name: "QS-A", brandName: "Keli", revision: 1 },
];

function openNewProductForm(
  refresh = vi.fn(async () => { }),
  brands = DEFAULT_BRANDS,
  models = DEFAULT_MODELS,
) {
  mount(
    <ProductMaster
      products={[]}
      brands={brands}
      models={models}
      admin={true}
      refresh={refresh}
    />,
  );
  const newButton = [...host.querySelectorAll("button")].find((btn) =>
    btn.textContent.includes("New product"),
  );
  act(() => newButton.click());
}

test("Load Cell shows aligned pair rows, Class 1 to 6, unit selectors, and warranty options", async () => {
  const refresh = vi.fn(async () => { });
  let posted;
  vi.mocked(api).mockImplementation(async (path, options) => {
    posted = { path, method: options?.method, body: JSON.parse(options.body) };
    return { id: 1, revision: 1, ...posted.body };
  });

  openNewProductForm(refresh);
  chooseSelect("Product Name", "Load Cell");
  const pairRows = [...host.querySelectorAll(".product-pair-row")];
  expect(pairRows).toHaveLength(4);
  expect(pairRows[0].textContent).toContain("Product Name");
  expect(pairRows[0].textContent).toContain("S.No");
  expect(pairRows[1].textContent).toContain("Brand");
  expect(pairRows[1].textContent).toContain("Model");
  expect(pairRows[2].textContent).toContain("Capacity");
  expect(pairRows[2].textContent).toContain("Classification");
  expect(pairRows[3].textContent).toContain("Cable Length");

  act(() => host.querySelector('[aria-label="Classification"]').click());
  const classes = [...document.querySelectorAll('[role="option"]')].map((el) =>
    el.textContent.trim(),
  );
  expect(classes).toContain("Class 1");
  expect(classes).toContain("Class 6");
  act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((el) => el.textContent.trim() === "Class 3")
      .click(),
  );

  act(() => host.querySelector('[aria-label="Cable length unit"]').click());
  expect(
    [...document.querySelectorAll('[role="option"]')].map((el) =>
      el.textContent.trim(),
    ),
  ).toEqual(["m", "cm", "inch", "mm"]);
  act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((el) => el.textContent.trim() === "cm")
      .click(),
  );

  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "LC-01");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Zemic");
  setInput(host.querySelector('[placeholder="Model name"]'), "HM9B");
  const capacityInput = host.querySelector('[aria-label="Capacity"]');
  const cableInput = host.querySelector('[aria-label="Cable Length"]');
  expect(capacityInput.getAttribute("inputmode")).toBe("decimal");
  expect(cableInput.getAttribute("inputmode")).toBe("decimal");
  setInput(capacityInput, "30abc");
  expect(capacityInput.value).toBe("30");
  chooseSelect("Capacity unit", "Ton");
  setInput(cableInput, "120xyz");
  expect(cableInput.value).toBe("120");
  chooseSelect("Warranty coverage", "Replacement");
  setInput(host.querySelector('[placeholder="e.g. 1"]'), "18");
  chooseSelect("Warranty unit", "Months");
  setInput(host.querySelector('[aria-label="Remarks"]'), "Alloy steel");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.path).toBe("/products");
  expect(posted.method).toBe("POST");
  expect(posted.body).toEqual({
    productName: "Load Cell",
    sNo: "LC-01",
    name: "",
    quantity: "",
    brand: "Zemic",
    model: "HM9B",
    capacity: "30 Ton",
    classification: "Class 3",
    cableLength: "120 cm",
    signalType: "",
    loadCellCount: "",
    displaySize: "",
    warranty: "yes",
    coverage: "replacement",
    years: "18",
    warrantyUnit: "months",
    remarks: "Alloy steel",
  });
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("Indicator omits Load Cell fields and supports Warranty No and Days", async () => {
  let posted;
  vi.mocked(api).mockImplementation(async (path, options) => {
    posted = { path, method: options?.method, body: JSON.parse(options.body) };
    return { id: 2, revision: 1, ...posted.body };
  });

  openNewProductForm();
  chooseSelect("Product Name", "Indicator");
  expect(host.querySelector('[placeholder="e.g. 500"]')).toBeNull();
  expect(host.querySelector('[aria-label="Capacity unit"]')).toBeNull();
  expect(host.querySelector('[aria-label="Classification"]')).toBeNull();
  expect(host.querySelector('[placeholder="e.g. 5"]')).toBeNull();
  expect(host.querySelector('[aria-label="Cable length unit"]')).toBeNull();

  act(() =>
    host.querySelector('input[name="product-warranty"][value="no"]').click(),
  );
  expect(host.querySelector('[aria-label="Warranty coverage"]')).toBeNull();
  expect(host.querySelector('[placeholder="e.g. 1"]')).toBeNull();

  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "IND-09");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Yaohua");
  setInput(host.querySelector('[placeholder="Model name"]'), "XK3190-A12E");
  setInput(host.querySelector('[aria-label="Remarks"]'), "LED display");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.body).toEqual({
    productName: "Indicator",
    sNo: "IND-09",
    name: "",
    quantity: "",
    brand: "Yaohua",
    model: "XK3190-A12E",
    capacity: "",
    classification: "",
    cableLength: "",
    signalType: "",
    loadCellCount: "",
    displaySize: "",
    warranty: "no",
    coverage: "",
    years: "",
    warrantyUnit: "",
    remarks: "LED display",
  });

  act(() =>
    [...host.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("New product"))
      .click(),
  );
  chooseSelect("Product Name", "Indicator");
  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "IND-10");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Laumas");
  setInput(host.querySelector('[placeholder="Model name"]'), "W100");
  setInput(host.querySelector('[placeholder="e.g. 1"]'), "90");
  chooseSelect("Warranty unit", "Days");
  setInput(host.querySelector('[aria-label="Remarks"]'), "Panel mount");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.body).toEqual({
    productName: "Indicator",
    sNo: "IND-10",
    name: "",
    quantity: "",
    brand: "Laumas",
    model: "W100",
    capacity: "",
    classification: "",
    cableLength: "",
    signalType: "",
    loadCellCount: "",
    displaySize: "",
    warranty: "yes",
    coverage: "service",
    years: "90",
    warrantyUnit: "days",
    remarks: "Panel mount",
  });
});

test("Junction Box and Jumbo Display expose their dedicated fields", async () => {
  let posted;
  vi.mocked(api).mockImplementation(async (path, options) => {
    posted = { path, method: options?.method, body: JSON.parse(options.body) };
    return { id: 3, revision: 1, ...posted.body };
  });

  openNewProductForm();
  chooseSelect("Product Name", "Junction Box");
  expect(host.querySelector('[placeholder="Model name"]')).toBeNull();
  expect(host.querySelector('[aria-label="Digital / Analog"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="No. of Load Cells"]')).not.toBeNull();

  act(() => host.querySelector('[aria-label="No. of Load Cells"]').click());
  expect(
    [...document.querySelectorAll('[role="option"]')].map((el) =>
      el.textContent.trim(),
    ),
  ).toEqual([
    "Select load cells",
    "4 Load Cell",
    "6 Load Cell",
    "8 Load Cell",
    "10 Load Cell",
  ]);
  act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((el) => el.textContent.trim() === "8 Load Cell")
      .click(),
  );

  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "JB-05");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Weider");
  chooseSelect("Digital / Analog", "Analog");
  setInput(host.querySelector('[placeholder="e.g. 1"]'), "1");
  setInput(host.querySelector('[aria-label="Remarks"]'), "IP67");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.body).toEqual({
    productName: "Junction Box",
    sNo: "JB-05",
    name: "",
    quantity: "",
    brand: "Weider",
    model: "",
    capacity: "",
    classification: "",
    cableLength: "",
    signalType: "Analog",
    loadCellCount: "8 Load Cell",
    displaySize: "",
    warranty: "yes",
    coverage: "service",
    years: "1",
    warrantyUnit: "years",
    remarks: "IP67",
  });

  act(() =>
    [...host.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("New product"))
      .click(),
  );
  chooseSelect("Product Name", "Jumbo Display");
  expect(host.querySelector('[placeholder="Model name"]')).not.toBeNull();
  expect(host.querySelector('[placeholder="e.g. 100"]')).not.toBeNull();

  act(() => host.querySelector('[aria-label="Display size unit"]').click());
  expect(
    [...document.querySelectorAll('[role="option"]')].map((el) =>
      el.textContent.trim(),
    ),
  ).toEqual(["mm", "cm", "m", "inch"]);
  act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((el) => el.textContent.trim() === "inch")
      .click(),
  );

  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "JD-01");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Weider");
  setInput(host.querySelector('[placeholder="Model name"]'), "JD-4");
  setInput(host.querySelector('[placeholder="e.g. 100"]'), "4");
  setInput(host.querySelector('[placeholder="e.g. 1"]'), "1");
  setInput(host.querySelector('[aria-label="Remarks"]'), "Red LED");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.body).toEqual({
    productName: "Jumbo Display",
    sNo: "JD-01",
    name: "",
    quantity: "",
    brand: "Weider",
    model: "JD-4",
    capacity: "",
    classification: "",
    cableLength: "",
    signalType: "",
    loadCellCount: "",
    displaySize: "4 inch",
    warranty: "yes",
    coverage: "service",
    years: "1",
    warrantyUnit: "years",
    remarks: "Red LED",
  });
});

test("Product Master supports search, admin editing, and read-only view for standard users", async () => {
  const savedProducts = [
    {
      id: 11,
      revision: 1,
      productName: "Load Cell",
      sNo: "LC-101",
      brand: "Keli",
      model: "QS-A",
      capacity: "20 Ton",
      classification: "Class 2",
      cableLength: "10 m",
      warranty: "yes",
      coverage: "service",
      years: "1",
      remarks: "IP68",
    },
    {
      id: 12,
      revision: 1,
      productName: "Indicator",
      sNo: "IND-202",
      brand: "Weider",
      model: "WI-500",
      capacity: "",
      classification: "",
      cableLength: "",
      warranty: "no",
      coverage: "",
      years: "",
      remarks: "Stainless housing",
    },
  ];

  mount(
    <ProductMaster products={savedProducts} admin={false} refresh={vi.fn()} />,
  );
  const headers = [...host.querySelectorAll("thead th")].map((th) =>
    th.textContent.trim(),
  );
  expect(headers.slice(0, 9)).toEqual([
    "Product Name",
    "S.No",
    "Brand",
    "Model",
    "Capacity",
    "Classification",
    "Cable Length",
    "Warranty",
    "Remarks",
  ]);
  act(() =>
    [...host.querySelectorAll('[role="tab"]')]
      .find((t) => t.textContent.startsWith("Indicator"))
      .click(),
  );
  setInput(host.querySelector('[aria-label="Search products"]'), "Weider");
  expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(host.textContent).toContain("WI-500");

  const viewBtn = [...host.querySelectorAll("tbody button")][0];
  expect(viewBtn.textContent.trim()).toBe("View");
  act(() => viewBtn.click());
  expect(host.querySelector('[placeholder="Brand name"]').disabled).toBe(true);
  expect(
    [...host.querySelectorAll("button")].find((b) =>
      b.textContent.includes("Save product"),
    ),
  ).toBeUndefined();

  act(() => root.unmount());
  host.remove();

  let updated;
  vi.mocked(api).mockImplementation(async (path, options) => {
    updated = { path, method: options?.method, body: JSON.parse(options.body) };
    return updated.body;
  });

  mount(
    <ProductMaster
      products={savedProducts}
      brands={DEFAULT_BRANDS}
      models={DEFAULT_MODELS}
      admin={true}
      refresh={vi.fn(async () => { })}
    />,
  );
  const editButtons = [...host.querySelectorAll("tbody button")];
  expect(editButtons[0].textContent.trim()).toBe("Edit");
  act(() => editButtons[0].click());
  expect(host.querySelector('[placeholder="e.g. 500"]').value).toBe("20");
  expect(
    host.querySelector('[aria-label="Capacity unit"]').textContent.trim(),
  ).toBe("Ton");
  expect(host.querySelector('[placeholder="e.g. 5"]').value).toBe("10");
  expect(
    host.querySelector('[aria-label="Cable length unit"]').textContent.trim(),
  ).toBe("m");
  setInput(host.querySelector('[placeholder="e.g. 500"]'), "500");
  chooseSelect("Capacity unit", "kg");
  setInput(host.querySelector('[placeholder="e.g. 5"]'), "250");
  chooseSelect("Cable length unit", "mm");
  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(updated.path).toBe("/products/11");
  expect(updated.method).toBe("PUT");
  expect(updated.body.id).toBe(11);
  expect(updated.body.revision).toBe(1);
  expect(updated.body.capacity).toBe("500 kg");
  expect(updated.body.cableLength).toBe("250 mm");
});

test("App renders Back to products near notification and omits New product heading", async () => {
  vi.mocked(api).mockImplementation(async (path) => {
    if (
      path === "/customers" ||
      path === "/products" ||
      path === "/brands" ||
      path === "/models"
    )
      return [];
    if (path === "/quotations" || path === "/approval-requests") return [];
    if (path.startsWith("/quotations/next-number"))
      return { number: "2026112601" };
    throw new Error("Unexpected request " + path);
  });

  await act(async () =>
    mount(<App user={{ id: 1, name: "Admin", role: "admin" }} />),
  );
  act(() => host.querySelector('[title="Master"]').click());
  await act(async () =>
    host.querySelector('[title="Product Master"]').click(),
  );

  expect(
    [...host.querySelectorAll(".heading-actions button")].some((btn) =>
      btn.textContent.includes("Back to products"),
    ),
  ).toBe(false);

  const newBtn = [...host.querySelectorAll("button")].find((btn) =>
    btn.textContent.includes("New product"),
  );
  act(() => newBtn.click());

  expect(
    [...host.querySelectorAll("h2")].some((h) =>
      h.textContent.includes("New product"),
    ),
  ).toBe(false);

  const headerButtons = [...host.querySelectorAll(".heading-actions button")];
  const backIdx = headerButtons.findIndex((b) =>
    b.textContent.includes("Back to products"),
  );
  const bellIdx = headerButtons.findIndex((b) =>
    (b.getAttribute("aria-label") || "").startsWith("Approval requests"),
  );
  expect(backIdx).toBeGreaterThanOrEqual(0);
  expect(bellIdx).toBeGreaterThanOrEqual(0);
  expect(Math.abs(backIdx - bellIdx)).toBe(1);

  act(() => headerButtons[backIdx].click());
  expect(host.querySelector(".product-master-card")).not.toBeNull();
});

test("App navigates to Brand Master and Model Master screens", async () => {
  const brands = [{ id: 1, name: "Zemic", revision: 1 }];
  const models = [{ id: 1, name: "HM9B", brandName: "Zemic", revision: 1 }];

  vi.mocked(api).mockImplementation(async (path) => {
    if (path === "/customers" || path === "/products" || path === "/quotations" || path === "/approval-requests")
      return [];
    if (path.startsWith("/quotations/next-number"))
      return { number: "2026112601" };
    if (path === "/brands") return brands;
    if (path === "/models") return models;
    throw new Error("Unexpected request " + path);
  });

  await act(async () =>
    mount(<App user={{ id: 1, name: "Admin", role: "admin" }} />),
  );
  act(() => host.querySelector('[title="Master"]').click());
  await act(async () =>
    host.querySelector('[title="Brand Master"]').click(),
  );
  expect(host.textContent).toContain("Zemic");

  act(() => host.querySelector('[title="Master"]').click());
  await act(async () =>
    host.querySelector('[title="Model Master"]').click(),
  );
  expect(host.textContent).toContain("HM9B");
});

test("Product Master asks to add missing Brand and Model to master data", async () => {
  const brands = [{ id: 1, name: "Zemic", revision: 1 }];
  const models = [{ id: 1, name: "HM9B", brandName: "Zemic", revision: 1 }];
  const products = [];

  vi.mocked(api).mockImplementation(async (path, options) => {
    if (path === "/brands" && options?.method === "POST") {
      const body = JSON.parse(options.body);
      const created = { id: brands.length + 1, name: body.name, revision: 1 };
      brands.push(created);
      return created;
    }
    if (path === "/models" && options?.method === "POST") {
      const body = JSON.parse(options.body);
      const created = {
        id: models.length + 1,
        name: body.name,
        brandName: body.brandName || "",
        revision: 1,
      };
      models.push(created);
      return created;
    }
    if (path === "/products" && options?.method === "POST") {
      const body = JSON.parse(options.body);
      const created = { id: products.length + 1, revision: 1, ...body };
      products.push(created);
      return created;
    }
    throw new Error("Unexpected request " + path);
  });

  function Harness() {
    const [brandList, setBrandList] = React.useState(brands);
    const [modelList, setModelList] = React.useState(models);
    return (
      <ProductMaster
        products={products}
        brands={brandList}
        models={modelList}
        admin={true}
        refresh={vi.fn(async () => { })}
        onAddBrand={async (name) => {
          const created = await api("/brands", {
            method: "POST",
            body: JSON.stringify({ name }),
          });
          setBrandList([...brands]);
          return created;
        }}
        onAddModel={async (name, brandName) => {
          const created = await api("/models", {
            method: "POST",
            body: JSON.stringify({ name, brandName }),
          });
          setModelList([...models]);
          return created;
        }}
      />
    );
  }

  mount(<Harness />);
  act(() =>
    [...host.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("New product"))
      .click(),
  );

  chooseSelect("Product Name", "Indicator");
  setInput(host.querySelector('[placeholder="Brand name"]'), "Mettler");
  expect(host.textContent).toContain("Not in Brand Master.");
  setInput(host.querySelector('[placeholder="Model name"]'), "IND570");
  expect(host.textContent).toContain("Not in Model Master.");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(host.querySelector('[role="alert"]').textContent).toContain(
    "Brand Master",
  );

  await act(async () =>
    [...host.querySelectorAll(".master-missing-add-button")]
      .find((b) => b.textContent.includes('Add "Mettler"'))
      .click(),
  );
  expect(brands.some((b) => b.name === "Mettler")).toBe(true);

  await act(async () =>
    [...host.querySelectorAll(".master-missing-add-button")]
      .find((b) => b.textContent.includes('Add "IND570"'))
      .click(),
  );
  expect(
    models.some((m) => m.name === "IND570" && m.brandName === "Mettler"),
  ).toBe(true);

  setInput(host.querySelector('[placeholder="e.g. 1"]'), "1");
  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(products).toHaveLength(1);
  expect(products[0].brand).toBe("Mettler");
  expect(products[0].model).toBe("IND570");
});

test("Product Master filters by product type tab and pre-selects that type for New product", () => {
  const savedProducts = [
    {
      id: 1,
      revision: 1,
      productName: "Load Cell",
      sNo: "LC-1",
      brand: "Zemic",
      model: "HM9B",
      capacity: "30 Ton",
      classification: "Class 3",
      cableLength: "10 m",
      warranty: "yes",
      coverage: "service",
      years: "1",
      warrantyUnit: "years",
      remarks: "",
    },
    {
      id: 2,
      revision: 1,
      productName: "Junction Box",
      sNo: "JB-1",
      brand: "Weider",
      model: "",
      signalType: "Digital",
      loadCellCount: "8 Load Cell",
      warranty: "no",
      remarks: "",
    },
  ];

  mount(
    <ProductMaster
      products={savedProducts}
      brands={DEFAULT_BRANDS}
      models={DEFAULT_MODELS}
      admin={true}
      refresh={vi.fn()}
    />,
  );

  expect(host.querySelector(".product-master-card h2")).toBeNull();
  expect(host.textContent).not.toContain("saved product");
  expect(
    host.querySelector(".product-search-actions button")?.textContent,
  ).toContain("New product");

  const tabs = [...host.querySelectorAll('[role="tab"]')];
  expect(tabs.map((t) => t.textContent)).toEqual([
    "Load Cell1",
    "Indicator0",
    "Junction Box1",
    "Jumbo Display0",
    "Other0",
  ]);

  // Choosing Junction Box tab shows only Junction Box rows and Junction Box columns
  act(() =>
    tabs.find((t) => t.textContent.startsWith("Junction Box")).click(),
  );
  expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(host.textContent).toContain("8 Load Cell");
  expect(
    [...host.querySelectorAll("thead th")].map((th) => th.textContent.trim()),
  ).toEqual([
    "Product Name",
    "S.No",
    "Brand",
    "Type",
    "Load Cells",
    "Warranty",
    "Remarks",
    "Unique No.",
    "",
  ]);

  // Clicking New product while on Junction Box tab pre-selects Junction Box
  act(() =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent.includes("New product"))
      .click(),
  );
  expect(
    host.querySelector('[aria-label="Product Name"]').textContent.trim(),
  ).toBe("Junction Box");
  expect(host.querySelector('[aria-label="Digital / Analog"]')).not.toBeNull();
});

test("Other product type supports S.No, Name, numeric Quantity with unit dropdown, Warranty, and Remarks", async () => {
  let posted;
  vi.mocked(api).mockImplementation(async (path, options) => {
    posted = { path, method: options?.method, body: JSON.parse(options.body) };
    return { id: 9, revision: 1, ...posted.body };
  });

  openNewProductForm();
  chooseSelect("Product Name", "Other");
  expect(host.querySelector('[aria-label="Brand"]')).toBeNull();
  expect(host.querySelector('[aria-label="Model"]')).toBeNull();
  expect(host.querySelector('input[name="product-warranty"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="Remarks"]')).not.toBeNull();

  const quantityInput = host.querySelector('[aria-label="Quantity"]');
  expect(quantityInput.getAttribute("inputmode")).toBe("decimal");
  act(() => host.querySelector('[aria-label="Quantity unit"]').click());
  expect(
    [...document.querySelectorAll('[role="option"]')].map((el) =>
      el.textContent.trim(),
    ),
  ).toEqual(["No.s", "kg", "m", "l", "box"]);
  act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((el) => el.textContent.trim() === "box")
      .click(),
  );

  setInput(host.querySelector('[placeholder="Serial number / S.No"]'), "OTH-1");
  setInput(host.querySelector('[placeholder="Product name"]'), "Cable Gland");
  setInput(quantityInput, "25abc");
  expect(quantityInput.value).toBe("25");
  chooseSelect("Warranty coverage", "Replacement");
  setInput(host.querySelector('[aria-label="Warranty duration"]'), "6");
  chooseSelect("Warranty unit", "Months");
  setInput(host.querySelector('[aria-label="Remarks"]'), "Waterproof");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  expect(posted.body).toEqual({
    productName: "Other",
    sNo: "OTH-1",
    name: "Cable Gland",
    quantity: "25 box",
    brand: "",
    model: "",
    capacity: "",
    classification: "",
    cableLength: "",
    signalType: "",
    loadCellCount: "",
    displaySize: "",
    warranty: "yes",
    coverage: "replacement",
    years: "6",
    warrantyUnit: "months",
    remarks: "Waterproof",
  });
});

test("Product Master generates unique number with 2x2.5cm QR label and supports QR/number lookup", async () => {
  const savedRecord = {
    id: 5,
    revision: 1,
    productCode: "100005",
    productName: "Load Cell",
    sNo: "LC-505",
    name: "",
    quantity: "",
    brand: "Zemic",
    model: "HM9B",
    capacity: "30 Ton",
    classification: "Class 3",
    cableLength: "10 m",
    signalType: "",
    loadCellCount: "",
    displaySize: "",
    warranty: "yes",
    coverage: "service",
    years: "1",
    warrantyUnit: "years",
    remarks: "QR tracked",
  };

  vi.mocked(api).mockImplementation(async (path, options) => {
    if (path === "/products" && options?.method === "POST") {
      return savedRecord;
    }
    if (path === "/products/lookup?code=100005") {
      return savedRecord;
    }
    throw new Error(`Unexpected request: ${path}`);
  });

  openNewProductForm();
  chooseSelect("Product Name", "Load Cell");
  // Preview unique number and 2 cm x 2.5 cm QR sticker while creating
  expect(host.querySelector('[data-qr-code="100001"]')).not.toBeNull();
  expect(
    host.querySelector('[data-qr-code="100001"] svg path'),
  ).not.toBeNull();

  setInput(host.querySelector('[placeholder="Brand name"]'), "Zemic");
  setInput(host.querySelector('[placeholder="Model name"]'), "HM9B");
  setInput(host.querySelector('[placeholder="e.g. 1"]'), "1");

  await act(async () =>
    host
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  // Saved product opens its generated 2 cm x 2.5 cm QR label modal
  const qrDialog = host.querySelector('[role="dialog"][aria-label="Product QR Code Generated"]');
  expect(qrDialog).not.toBeNull();
  expect(qrDialog.textContent).toContain("100005");
  expect(qrDialog.textContent).toContain("2 cm x 2.5 cm");
  expect(qrDialog.querySelector('[data-qr-code="100005"] svg path')).not.toBeNull();

  act(() =>
    qrDialog.querySelector('[aria-label="Close QR label"]').click(),
  );

  // Open Scan / Lookup QR and enter the unique number
  act(() =>
    [...host.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("Scan / Lookup QR"))
      .click(),
  );

  const lookupDialog = host.querySelector('[role="dialog"][aria-label="Scan QR or Enter Number"]');
  expect(lookupDialog).not.toBeNull();
  setInput(
    lookupDialog.querySelector('[aria-label="Unique product number"]'),
    "100005",
  );
  await act(async () =>
    lookupDialog
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  const resultCard = lookupDialog.querySelector('[aria-label="Scanned product details"]');
  expect(resultCard).not.toBeNull();
  expect(resultCard.textContent).toContain("100005");
  expect(resultCard.textContent).toContain("LC-505");
  expect(resultCard.textContent).toContain("Zemic");
  expect(resultCard.textContent).toContain("HM9B");
  expect(resultCard.textContent).toContain("30 Ton");
  expect(resultCard.textContent).toContain("QR tracked");
  expect(resultCard.querySelector('[data-qr-code="100005"] svg path')).not.toBeNull();

  act(() =>
    [...resultCard.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("Open Product"))
      .click(),
  );
  expect(host.querySelector('[placeholder="Brand name"]').value).toBe("Zemic");
});

test("Scan / Lookup falls back to loaded products if backend lookup route returns HTML 404", async () => {
  const savedProducts = [
    {
      id: 2,
      revision: 1,
      productName: "Indicator",
      sNo: "IND-2",
      brand: "Yaohua",
      model: "A12E",
      warranty: "no",
      remarks: "Existing item",
    },
  ];
  vi.mocked(api).mockRejectedValue(
    Object.assign(new Error("Unable to connect to the quotation server."), {
      status: 404,
    }),
  );

  mount(
    <ProductMaster
      products={savedProducts}
      brands={DEFAULT_BRANDS}
      models={DEFAULT_MODELS}
      admin={true}
      refresh={vi.fn()}
    />,
  );

  act(() =>
    [...host.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("Scan / Lookup QR"))
      .click(),
  );
  const lookupDialog = host.querySelector('[role="dialog"][aria-label="Scan QR or Enter Number"]');
  setInput(
    lookupDialog.querySelector('[aria-label="Unique product number"]'),
    "100002",
  );
  await act(async () =>
    lookupDialog
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

  const resultCard = lookupDialog.querySelector('[aria-label="Scanned product details"]');
  expect(resultCard).not.toBeNull();
  expect(resultCard.textContent).toContain("Yaohua");
  expect(resultCard.textContent).toContain("A12E");
  expect(resultCard.textContent).toContain("Existing item");
});
