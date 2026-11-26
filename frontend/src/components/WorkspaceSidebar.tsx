import React, { useEffect, useState } from "react";
import {
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  Tag,
  UserRound,
  Users,
  ClipboardCheck,
  Folder,
  ChevronDown,
} from "lucide-react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";

interface WorkspaceSidebarProps {
  view: string;
  count: number;
  setView: (view: string) => void;
  isAdmin?: boolean;
  user?: { name: string; username?: string; role: string };
  onLogout?: () => void;
}

export default function WorkspaceSidebar({
  view,
  count,
  setView,
  isAdmin = false,
  user,
  onLogout,
}: WorkspaceSidebarProps) {
  const isMasterView =
    view === "customers" ||
    view === "products" ||
    view === "brands" ||
    view === "models";
  const [open, setOpen] = useState(false);
  const [masterOpen, setMasterOpen] = useState(isMasterView);
  useEffect(() => {
    if (isMasterView) setMasterOpen(true);
  }, [isMasterView]);
  const iconClass = "h-5 w-5 shrink-0 text-neutral-700 dark:text-neutral-200";
  const links = [
    {
      label: "Dashboard",
      href: "#dashboard",
      icon: <LayoutDashboard className={iconClass} />,
      action: () => setView("list"),
      active: view === "list",
    },
    {
      label: "Sales Quotation",
      href: "#quotation",
      icon: <FileText className={iconClass} />,
      action: () => setView("editor"),
      active: view === "editor",
    },
    {
      label: "Approval Management",
      href: "#approvals",
      icon: <ClipboardCheck className={iconClass} />,
      action: () => setView("requests"),
      active: view === "requests",
    },
    ...(isAdmin
      ? [
          {
            label: "Accounts",
            href: "#accounts",
            icon: <Users className={iconClass} />,
            action: () => setView("users"),
            active: view === "users",
          },
        ]
      : []),
  ];
  return (
    <Sidebar open={open} setOpen={setOpen}>
      <SidebarBody className="justify-between gap-10">
        <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <a
            href="#quotation"
            aria-label="Weider ERP home"
            onClick={(event) => {
              event.preventDefault();
              setView("editor");
            }}
            className="relative z-20 flex items-center space-x-2 py-1 text-sm font-normal text-black"
          >
            <img
              src="/weider-logo.png"
              alt="Weider logo"
              className={`${open ? "h-10 w-10" : "h-7 w-7"} shrink-0 rounded-sm object-contain`}
            />
            {open && (
              <span className="font-medium whitespace-pre text-black dark:text-white">
                Weider ERP
              </span>
            )}
          </a>
          <div className="mt-8 flex flex-col gap-2">
            {links.map((link) => (
              <SidebarLink
                key={link.href}
                link={link}
                title={link.label}
                aria-current={link.active ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  link.action();
                  setOpen(false);
                }}
              />
            ))}
            <div className="sidebar-master">
              <button
                type="button"
                title="Master"
                aria-expanded={open && masterOpen}
                className={`sidebar-master-toggle ${isMasterView ? "active" : ""}`}
                onClick={() => {
                  if (!open) {
                    setOpen(true);
                    setMasterOpen(true);
                  } else {
                    setMasterOpen((previous) => !previous);
                  }
                }}
              >
                <Folder className={iconClass} />
                {open && (
                  <>
                    <span>Master</span>
                    <ChevronDown
                      size={15}
                      className={
                        masterOpen
                          ? "master-chevron expanded"
                          : "master-chevron"
                      }
                    />
                  </>
                )}
              </button>
              {open && masterOpen && (
                <div className="sidebar-master-children">
                  <a
                    href="#customers"
                    className="sidebar-master-child"
                    title="Customer Master"
                    aria-current={view === "customers" ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      setView("customers");
                      setOpen(false);
                    }}
                  >
                    <UserRound size={17} />
                    Customer Master
                  </a>
                  <a
                    href="#products"
                    className="sidebar-master-child"
                    title="Product Master"
                    aria-current={view === "products" ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      setView("products");
                      setOpen(false);
                    }}
                  >
                    <Package size={17} />
                    Product Master
                  </a>
                  <a
                    href="#brands"
                    className="sidebar-master-child"
                    title="Brand Master"
                    aria-current={view === "brands" ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      setView("brands");
                      setOpen(false);
                    }}
                  >
                    <Tag size={17} />
                    Brand Master
                  </a>
                  <a
                    href="#models"
                    className="sidebar-master-child"
                    title="Model Master"
                    aria-current={view === "models" ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      setView("models");
                      setOpen(false);
                    }}
                  >
                    <Layers size={17} />
                    Model Master
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
        <div>
          {open && (
            <SidebarLink
              title={`${count} saved quotations`}
              link={{
                label: `${count} saved quotations`,
                href: "#dashboard",
                icon: null,
              }}
              onClick={(event) => {
                event.preventDefault();
                setView("list");
                setOpen(false);
              }}
            />
          )}
          {user && (
            <div className="sidebar-session mt-3 border-t border-neutral-200 pt-3">
              <div
                className="flex items-center gap-2 overflow-hidden py-2"
                title={`${user.username || user.name} · ${user.role === "admin" ? "Admin" : "User"}`}
              >
                <UserRound className={iconClass} />
                {open && (
                  <div className="min-w-0 text-sm">
                    <div className="truncate font-medium text-neutral-800">
                      {user.username || user.name}
                    </div>
                    <div className="text-xs text-neutral-500">
                      {user.role === "admin" ? "Admin" : "User"}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md py-2 text-left text-sm text-neutral-700 hover:text-black"
                title="Sign out"
                aria-label="Sign out"
                onClick={onLogout}
              >
                <LogOut className={iconClass} />
                {open && <span className="whitespace-pre">Sign out</span>}
              </button>
            </div>
          )}
        </div>
      </SidebarBody>
    </Sidebar>
  );
}
