// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import App from "../src/App";
import AuthGate from "../src/components/AuthGate";
import ApprovalManagement from "../src/components/ApprovalManagement";
import ApprovalPopup from "../src/components/ApprovalPopup";
import { api, setCsrfToken } from "../src/lib/api";
import { newQuotation } from "../src/lib/quotation";

vi.mock("../src/lib/api", () => ({ api: vi.fn(), setCsrfToken: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return {
    host,
    root,
    destroy: () => {
      act(() => root.unmount());
      host.remove();
      vi.clearAllMocks();
    },
  };
}
function button(host, label) {
  return [...host.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
}
function change(input, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("user submission stays locked until approval and editing locks preview again", async () => {
  let saved = {
    ...newQuotation(),
    id: 1,
    number: "QT-00001",
    status: "pending",
    revision: 1,
  };
  vi.mocked(api).mockImplementation(async (path, options) => {
    if (
      path === "/customers" ||
      path === "/products" ||
      path === "/brands" ||
      path === "/models"
    )
      return [];
    if (path === "/quotations" && options?.method === "POST") return saved;
    if (path === "/quotations")
      return [{ ...saved, customer: "Customer", total: 0 }];
    if (path.startsWith("/quotations/next-number"))
      return { number: "QT-00002" };
    if (path.startsWith("/quotations/1")) return saved;
    throw new Error("Unexpected request " + path);
  });
  const { host, root, destroy } = mount();
  try {
    await act(async () =>
      root.render(<App user={{ id: 2, name: "Sales User", role: "user" }} />),
    );
    expect(button(host, "Preview").disabled).toBe(true);
    expect(host.querySelector('[title="Accounts"]')).toBeNull();
    expect(button(host, "Submit for Approval")).toBeDefined();
    await act(async () =>
      host
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    expect(host.querySelector(".workflow-banner")).toBeNull();
    expect(button(host, "Preview").disabled).toBe(true);
    expect(button(host, "Pending Approval").disabled).toBe(true);
    saved = { ...saved, status: "approved" };
    await act(async () => host.querySelector('[title="Dashboard"]').click());
    await act(async () =>
      host.querySelector('[aria-label="Open QT-00001"]').click(),
    );
    expect(button(host, "Preview").disabled).toBe(false);
    expect(button(host, "Approved").disabled).toBe(true);
    expect(button(host, "Submit for Approval")).toBeUndefined();
    await act(async () => button(host, "Preview").click());
    expect(api).toHaveBeenCalledWith("/quotations/1/preview");
    expect(host.querySelector(".preview-modal")).not.toBeNull();
    expect(button(host, "Print / PDF").disabled).toBe(false);
    act(() => host.querySelector('[aria-label="Close preview"]').click());
    change(
      host.querySelector('[placeholder="Company or customer name"]'),
      "Changed company",
    );
    expect(button(host, "Preview").disabled).toBe(true);
    expect(button(host, "Submit for Approval").disabled).toBe(false);
  } finally {
    destroy();
  }
});

test("admin sees request names, products and prices and approves the saved revision", async () => {
  const quote = {
    ...newQuotation(),
    id: 7,
    number: "QT-00007",
    status: "pending",
    revision: 3,
  };
  let pending = [
    {
      id: 7,
      number: quote.number,
      revision: 3,
      requestedBy: "Sales Person",
      customer: "Acme Industries",
      total: 1180,
      products: [{ name: "Platform Scale", quantity: 1, price: 1000 }],
    },
  ];
  vi.mocked(api).mockImplementation(async (path, options) => {
    if (
      path === "/customers" ||
      path === "/products" ||
      path === "/brands" ||
      path === "/models"
    )
      return [];
    if (path === "/quotations") return [];
    if (path.startsWith("/quotations/next-number"))
      return { number: "QT-00008" };
    if (path === "/approval-requests") return pending;
    if (path === "/quotations/7/approve") {
      expect(JSON.parse(options.body)).toEqual({ revision: 3 });
      pending = [];
      return { ...quote, status: "approved" };
    }
    if (path === "/users") return [];
    throw new Error("Unexpected request " + path);
  });
  const { host, root, destroy } = mount();
  try {
    await act(async () =>
      root.render(<App user={{ id: 1, name: "Admin", role: "admin" }} />),
    );
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(
      "QT-00007",
    );
    await act(async () =>
      host.querySelector('[aria-label="Close pending approvals"]').click(),
    );
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    await act(async () =>
      host.querySelector('[aria-label="Approval requests (1)"]').click(),
    );
    for (const text of [
      "Sales Person",
      "Acme Industries",
      "Platform Scale",
      "1,000.00",
      "1,180.00",
    ])
      expect(host.textContent).toContain(text);
    await act(async () => button(host, "Approve").click());
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(
      host.querySelector('[aria-label="Approval requests (0)"]'),
    ).not.toBeNull();
    expect(host.querySelector('.page-heading [title="Accounts"]')).toBeNull();
    await act(async () => host.querySelector('[title="Accounts"]').click());
    expect(host.textContent).toContain("Create account");
  } finally {
    destroy();
  }
});

test("sign in restores only authenticated sessions and clears them on expiry", async () => {
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === "/auth/me") {
      const error = new Error("Please sign in.");
      error.status = 401;
      throw error;
    }
    if (path === "/auth/login")
      return {
        user: { name: "Sales User", role: "user" },
        csrf: "test-csrf",
        userCanPrintApproved: true,
      };
    throw new Error("Unexpected request " + path);
  });
  const { host, root, destroy } = mount();
  try {
    await act(async () =>
      root.render(<AuthGate>{(user) => <p>Welcome {user.name}</p>}</AuthGate>),
    );
    expect(host.textContent).toContain("Sign in to Weider ERP");
    change(host.querySelector('[autocomplete="username"]'), "sales");
    change(host.querySelector('[type="password"]'), "Example-password");
    await act(async () =>
      host
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    expect(host.textContent).toContain("Welcome Sales User");
    expect(setCsrfToken).toHaveBeenCalledWith("test-csrf");
    act(() => window.dispatchEvent(new Event("session-expired")));
    expect(host.textContent).toContain("Sign in to Weider ERP");
    expect(setCsrfToken).toHaveBeenCalledWith("");
  } finally {
    destroy();
  }
});

test("approval management separates all statuses and reserves decisions for admins", async () => {
  const quotes = ["pending", "approved", "rejected"].map((status, i) => ({
    id: i + 1,
    number: `QT-0000${i + 1}`,
    customer: `${status} customer`,
    status,
    total: 1180,
    revision: 1,
    requestedBy: "Sales User",
    products: [{ name: "Platform Scale", quantity: 1, price: 1000 }],
  }));
  const approve = vi.fn(),
    reject = vi.fn(),
    preview = vi.fn(),
    open = vi.fn();
  const { host, root, destroy } = mount();
  const screen = (admin) => (
    <ApprovalManagement
      quotes={quotes}
      admin={admin}
      approve={approve}
      reject={reject}
      preview={preview}
      open={open}
    />
  );
  try {
    await act(async () => root.render(screen(true)));
    expect(host.querySelector("tbody").textContent).toContain(
      "pending customer",
    );
    expect(host.querySelector("tbody").textContent).not.toContain(
      "approved customer",
    );
    act(() => button(host, "Reject").click());
    expect(reject).toHaveBeenCalledWith(quotes[0]);
    act(() => host.querySelector("#approval-tab-approved").click());
    expect(host.querySelector("tbody").textContent).toContain(
      "approved customer",
    );
    expect(button(host, "Approve")).toBeUndefined();
    act(() => button(host, "Preview / PDF").click());
    expect(preview).toHaveBeenCalledWith(quotes[1]);
    act(() => host.querySelector("#approval-tab-rejected").click());
    expect(host.querySelector("tbody").textContent).toContain(
      "rejected customer",
    );
    expect(button(host, "Preview / PDF")).toBeUndefined();
    await act(async () => root.render(screen(false)));
    act(() => host.querySelector("#approval-tab-pending").click());
    expect(button(host, "Approve")).toBeUndefined();
    expect(button(host, "Reject")).toBeUndefined();
    expect(button(host, "Review / Edit")).toBeDefined();
  } finally {
    destroy();
  }
});

test("approval popup shows one request at a time and advances when the current request is decided", async () => {
  const requests = [1, 2].map((id) => ({
    id,
    number: `QT-0000${id}`,
    customer: `Customer ${id}`,
    requestedBy: "Sales User",
    total: 1000,
    products: [{ name: `Scale ${id}`, price: 1000, quantity: 1 }],
  }));
  const approve = vi.fn();
  const { host, root, destroy } = mount();
  const content = (items) => (
    <ApprovalPopup
      requests={items}
      open={vi.fn()}
      approve={approve}
      reject={vi.fn()}
      onClose={vi.fn()}
    />
  );
  try {
    await act(async () => root.render(content(requests)));
    expect(host.querySelectorAll(".approval-request-card")).toHaveLength(1);
    expect(host.querySelector(".approval-request-card").textContent).toContain(
      "Customer 1",
    );
    expect(
      host.querySelector(".approval-popup-navigation").textContent,
    ).toContain("1 of 2");
    expect(
      host.querySelector('[aria-label="Previous approval request"]').disabled,
    ).toBe(true);
    act(() =>
      host.querySelector('[aria-label="Next approval request"]').click(),
    );
    expect(host.querySelector(".approval-request-card").textContent).toContain(
      "Customer 2",
    );
    expect(
      host.querySelector('[aria-label="Next approval request"]').disabled,
    ).toBe(true);
    act(() =>
      host.querySelector('[aria-label="Previous approval request"]').click(),
    );
    act(() => button(host, "Approve").click());
    expect(approve).toHaveBeenCalledWith(requests[0]);
    await act(async () => root.render(content(requests.slice(1))));
    expect(host.querySelector(".approval-request-card").textContent).toContain(
      "Customer 2",
    );
    expect(
      host.querySelector(".approval-popup-navigation").textContent,
    ).toContain("1 of 1");
    expect(
      host.querySelector('[aria-label="Next approval request"]').disabled,
    ).toBe(true);
  } finally {
    destroy();
  }
});

test("Bill To searches saved customers, fills all fields and clears the link for a new customer name", async () => {
  const customer = {
    ...newQuotation().billTo,
    id: 9,
    revision: 1,
    name: "Acme Industries",
    address1: "12 Industrial Road",
    address2: "Peelamedu",
    city: "Coimbatore",
    district: "Coimbatore",
    state: "Tamil Nadu",
    pin: "641004",
    gst: "33ABCDE1234F1Z5",
    contactName: "Ramesh",
    phone: "9876543210",
    email: "sales@example.com",
  };
  let submitted;
  vi.mocked(api).mockImplementation(async (path, options) => {
    if (path === "/products" || path === "/brands" || path === "/models")
      return [];
    if (path === "/customers") return [customer];
    if (path === "/quotations" && options?.method === "POST") {
      submitted = JSON.parse(options.body);
      return {
        ...submitted,
        id: 1,
        number: "2026110701",
        revision: 1,
        status: "pending",
      };
    }
    if (path === "/quotations") return [];
    if (path.startsWith("/quotations/next-number"))
      return { number: "2026110701" };
    if (path === "/approval-requests") return [];
    throw new Error("Unexpected request " + path);
  });
  const { host, root, destroy } = mount();
  try {
    await act(async () =>
      root.render(<App user={{ id: 1, role: "admin", name: "Admin" }} />),
    );
    const name = host.querySelector('[placeholder="Company or customer name"]');
    act(() => name.focus());
    change(name, "Acme");
    expect(document.querySelector('[role="option"]').textContent).toContain(
      "Acme Industries",
    );
    act(() => document.querySelector('[role="option"]').click());
    const bill = host.querySelector(".party-card");
    expect(bill.querySelector('[placeholder="Street address"]').value).toBe(
      customer.address1,
    );
    expect(bill.querySelector('[placeholder="City"]').value).toBe(
      customer.city,
    );
    expect(bill.querySelector('[placeholder="Phone number"]').value).toBe(
      customer.phone,
    );
    expect(bill.querySelector('[placeholder="name@company.com"]').value).toBe(
      customer.email,
    );
    await act(async () =>
      host
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    expect(submitted.customerId).toBe(9);
    expect(submitted.billTo).toEqual(
      Object.fromEntries(
        Object.entries(customer).filter(
          ([key]) => !["id", "revision"].includes(key),
        ),
      ),
    );
    change(name, "Another company");
    await act(async () =>
      host
        .querySelector("form")
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    expect(submitted.customerId).toBeNull();
    expect(submitted.billTo.name).toBe("Another company");
    act(() => host.querySelector('[title="Master"]').click());
    await act(async () =>
      host.querySelector('[title="Customer Master"]').click(),
    );
    expect(host.querySelector(".customer-master-card").textContent).toContain(
      "Acme Industries",
    );
  } finally {
    destroy();
  }
});
