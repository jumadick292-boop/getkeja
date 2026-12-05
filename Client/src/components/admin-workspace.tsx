"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BadgeDollarSign,
  Banknote,
  ReceiptText,
  Scale,
  ArrowRight,
  Building2,
  BriefcaseBusiness,
  FileWarning,
  ChevronDown,
  ClipboardList,
  Download,
  KeyRound,
  LogOut,
  Menu,
  Search,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/providers/auth-provider";

const navigation = [
  { href: "/admin", label: "Overview", icon: Building2 },
  {
    href: "/admin/analytics",
    label: "Analytics",
    icon: Activity,
    permission: "admin.users.view",
  },
  {
    href: "/admin/exports",
    label: "Data exports",
    icon: ClipboardList,
    exportPermissions: [
      "admin.users.view",
      "admin.audit.view",
      "property.moderate",
      "rental.operations.view",
      "finance.overview.view",
      "finance.transactions.view",
      "finance.invoices.view",
      "finance.receipts.view",
      "finance.deposits.view",
      "finance.audit.view",
      "wallet.admin.view",
      "wallet.admin.transactions.view",
    ],
  },
  {
    href: "/admin/users",
    label: "User management",
    icon: Users,
    permission: "admin.users.view",
  },
  {
    href: "/admin/access",
    label: "Roles & permissions",
    icon: KeyRound,
    permission: "admin.roles.manage",
  },
  {
    href: "/admin/audit",
    label: "Audit log",
    icon: Activity,
    permission: "admin.audit.view",
  },
  {
    href: "/admin/providers/verification",
    label: "Provider verification",
    icon: BriefcaseBusiness,
    superAdminOnly: true,
  },
  {
    href: "/admin/organisations/verification",
    label: "Organisation verification",
    icon: Building2,
    superAdminOnly: true,
  },
  {
    href: "/admin/complaints",
    label: "Complaints & reports",
    icon: FileWarning,
    superAdminOnly: true,
  },
  {
    href: "/admin/rentals/properties",
    label: "Rental properties",
    icon: Building2,
    permission: "rental.operations.view",
  },
  {
    href: "/admin/rentals/listings",
    label: "Rental listings",
    icon: ClipboardList,
    permission: "rental.operations.view",
  },
  {
    href: "/admin/rentals/applications",
    label: "Rental applications",
    icon: Users,
    permission: "rental.operations.view",
  },
  {
    href: "/admin/rentals/tenancies",
    label: "Tenancies",
    icon: KeyRound,
    permission: "rental.operations.view",
  },
  {
    href: "/admin/moderation",
    label: "Listing moderation",
    icon: ClipboardList,
    permission: "property.moderate",
  },
  {
    href: "/admin/finance",
    label: "Finance overview",
    icon: BadgeDollarSign,
    permission: "finance.overview.view",
  },
  {
    href: "/admin/finance/transactions",
    label: "Transactions",
    icon: Banknote,
    permission: "finance.transactions.view",
  },
  {
    href: "/admin/finance/invoices",
    label: "Invoices",
    icon: ClipboardList,
    permission: "finance.invoices.view",
  },
  {
    href: "/admin/finance/receipts",
    label: "Receipts",
    icon: ReceiptText,
    permission: "finance.receipts.view",
  },
  {
    href: "/admin/finance/reconciliation",
    label: "Reconciliation",
    icon: Scale,
    permission: "finance.reconciliation.view",
  },
  {
    href: "/admin/finance/deposits",
    label: "Deposits",
    icon: Building2,
    permission: "finance.deposits.view",
  },
  {
    href: "/admin/finance/audit",
    label: "Financial audit",
    icon: Activity,
    permission: "finance.audit.view",
  },
  {
    href: "/admin/finance/integrations",
    label: "Payment integrations",
    icon: Shield,
    permission: "finance.integrations.view",
  },
];

export type CentralAdminAccess = {
  isSuperAdmin: boolean;
  isModerator: boolean;
  permissions: string[];
};

export function resolveCentralAdminAccess(
  globalRoles: string[],
  permissions: string[],
): CentralAdminAccess {
  const isSuperAdmin = globalRoles.includes("super_admin");
  return {
    isSuperAdmin,
    isModerator: !isSuperAdmin && permissions.includes("property.moderate"),
    permissions,
  };
}

export function canEnterCentralAdminRoute(
  access: CentralAdminAccess,
  pathname: string,
): boolean {
  if (pathname.startsWith("/admin/exports")) {
    return (
      access.isSuperAdmin ||
      access.permissions.some((permission) =>
        [
          "admin.users.view",
          "admin.audit.view",
          "property.moderate",
          "rental.operations.view",
          "finance.overview.view",
          "finance.transactions.view",
          "finance.invoices.view",
          "finance.receipts.view",
          "finance.deposits.view",
          "finance.audit.view",
          "wallet.admin.view",
          "wallet.admin.transactions.view",
        ].includes(permission),
      )
    );
  }
  if (access.isSuperAdmin) return true;
  if (pathname === "/admin" || pathname === "/admin/moderation/profile") {
    return (
      access.isModerator ||
      access.permissions.some(
        (permission) =>
          permission === "property.moderate" ||
          permission.startsWith("admin.") ||
          permission.startsWith("finance.") ||
          permission === "rental.operations.view",
      )
    );
  }
  if (pathname.startsWith("/admin/moderation")) {
    return access.permissions.includes("property.moderate");
  }
  if (pathname.startsWith("/admin/users")) {
    return access.permissions.includes("admin.users.view");
  }
  if (pathname.startsWith("/admin/analytics")) {
    return access.permissions.includes("admin.users.view");
  }
  if (pathname.startsWith("/admin/access")) {
    return access.permissions.includes("admin.roles.manage");
  }
  if (pathname.startsWith("/admin/audit")) {
    return access.permissions.includes("admin.audit.view");
  }
  if (pathname.startsWith("/admin/rentals")) {
    return access.permissions.includes("rental.operations.view");
  }
  if (pathname.startsWith("/admin/finance")) {
    if (
      pathname === "/admin/finance" ||
      pathname.startsWith("/admin/finance/")
    ) {
      if (pathname.startsWith("/admin/finance/transactions")) {
        return access.permissions.includes("finance.transactions.view");
      }
      if (pathname.startsWith("/admin/finance/invoices")) {
        return access.permissions.includes("finance.invoices.view");
      }
      if (pathname.startsWith("/admin/finance/receipts")) {
        return access.permissions.includes("finance.receipts.view");
      }
      if (pathname.startsWith("/admin/finance/reconciliation")) {
        return access.permissions.includes("finance.reconciliation.view");
      }
      if (pathname.startsWith("/admin/finance/deposits")) {
        return access.permissions.includes("finance.deposits.view");
      }
      if (pathname.startsWith("/admin/finance/audit")) {
        return access.permissions.includes("finance.audit.view");
      }
      if (pathname.startsWith("/admin/finance/integrations")) {
        return access.permissions.includes("finance.integrations.view");
      }
      if (pathname === "/admin/finance") {
        return access.permissions.includes("finance.overview.view");
      }
    }
    return false;
  }
  if (
    pathname.startsWith("/admin/providers") ||
    pathname.startsWith("/admin/organisations") ||
    pathname.startsWith("/admin/complaints")
  ) {
    return false;
  }
  return false;
}

export function firstCentralAdminRoute(
  access: CentralAdminAccess,
): string | null {
  if (access.isSuperAdmin) return "/admin";
  if (access.permissions.includes("property.moderate")) {
    return "/admin/moderation";
  }
  if (access.permissions.includes("admin.users.view")) return "/admin/users";
  if (access.permissions.includes("admin.roles.manage")) return "/admin/access";
  if (access.permissions.includes("admin.audit.view")) return "/admin/audit";
  if (access.permissions.includes("rental.operations.view")) {
    return "/admin/rentals/properties";
  }
  const financeRouteByPermission: Array<[string, string]> = [
    ["finance.overview.view", "/admin/finance"],
    ["finance.transactions.view", "/admin/finance/transactions"],
    ["finance.invoices.view", "/admin/finance/invoices"],
    ["finance.receipts.view", "/admin/finance/receipts"],
    ["finance.reconciliation.view", "/admin/finance/reconciliation"],
    ["finance.deposits.view", "/admin/finance/deposits"],
    ["finance.audit.view", "/admin/finance/audit"],
    ["finance.integrations.view", "/admin/finance/integrations"],
  ];
  return (
    financeRouteByPermission.find(([permission]) =>
      access.permissions.includes(permission),
    )?.[1] ?? null
  );
}

function exportReportForPath(pathname: string): string | null {
  if (pathname === "/admin") return "platform-overview";
  if (pathname.startsWith("/admin/analytics")) return "user-growth";
  if (pathname.startsWith("/admin/users")) return "users";
  if (pathname.startsWith("/admin/providers/verification"))
    return "provider-verifications";
  if (pathname.startsWith("/admin/rentals/properties")) return "properties";
  if (pathname.startsWith("/admin/rentals/listings")) return "listings";
  if (pathname.startsWith("/admin/rentals/applications")) return "applications";
  if (pathname.startsWith("/admin/rentals/tenancies")) return "tenancies";
  if (pathname.startsWith("/admin/moderation")) return "moderation-history";
  if (pathname.startsWith("/admin/finance/transactions")) return "transactions";
  if (pathname.startsWith("/admin/finance/invoices")) return "invoices";
  if (pathname.startsWith("/admin/finance/receipts")) return "receipts";
  if (pathname.startsWith("/admin/finance/deposits")) return "deposits";
  if (pathname.startsWith("/admin/finance/audit")) return "financial-audit";
  if (pathname === "/admin/finance") return "financial-trends";
  if (pathname.startsWith("/admin/audit")) return "admin-audit";
  return null;
}

function exportFiltersForReport(report: string): string[] {
  const filters: Record<string, string[]> = {
    "platform-overview": ["fromDate", "toDate"],
    "user-growth": ["fromDate", "toDate"],
    users: ["search", "status"],
    "provider-verifications": ["search", "status"],
    properties: ["search", "status", "propertyType", "city", "county"],
    listings: ["search", "status", "city", "county"],
    applications: ["search", "status", "fromDate", "toDate"],
    tenancies: ["search", "status"],
    "moderation-history": ["fromDate", "toDate"],
    transactions: ["search", "status", "provider", "fromDate", "toDate"],
    invoices: ["search", "status", "propertyId", "fromDate", "toDate"],
    receipts: ["search", "status", "propertyId"],
    deposits: ["search", "status", "propertyId"],
    "financial-trends": ["fromDate", "toDate"],
    "financial-audit": ["type", "fromDate", "toDate"],
    "admin-audit": ["fromDate", "toDate"],
  };
  return filters[report] ?? [];
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const permissions = user?.permissions ?? [];
  const platformRoles = user?.globalRoles ?? [];
  const access = resolveCentralAdminAccess(platformRoles, permissions);
  const routePermitted = canEnterCentralAdminRoute(access, pathname);
  const canEnterCentralManagement =
    access.isSuperAdmin ||
    access.isModerator ||
    permissions.some(
      (permission) =>
        permission === "property.moderate" ||
        permission.startsWith("admin.") ||
        permission.startsWith("finance.") ||
        permission === "rental.operations.view",
    );
  const exportReport = exportReportForPath(pathname);
  const exportHref = exportReport
    ? `/admin/exports?report=${encodeURIComponent(exportReport)}`
    : null;

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (!canEnterCentralManagement) router.replace("/forbidden");
    else if (access.isModerator && pathname === "/admin")
      router.replace("/admin/moderation");
    else if (!routePermitted) router.replace("/forbidden");
  }, [
    access.isModerator,
    canEnterCentralManagement,
    loading,
    pathname,
    routePermitted,
    router,
    user,
  ]);

  useEffect(() => {
    if (!navigationOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavigationOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [navigationOpen]);

  if (loading || !user || !canEnterCentralManagement || !routePermitted) {
    return (
      <div className="workspace-loading" role="status">
        Verifying administrator access…
      </div>
    );
  }

  const visibleNavigation = navigation.filter(
    (item) =>
      access.isSuperAdmin ||
      (!("superAdminOnly" in item && item.superAdminOnly) &&
        (("exportPermissions" in item &&
          Array.isArray(item.exportPermissions) &&
          item.exportPermissions.some((permission) =>
            permissions.includes(permission),
          )) ||
          (!("exportPermissions" in item) &&
            (!("permission" in item) ||
              (typeof item.permission === "string" &&
                permissions.includes(item.permission)))))),
  );
  const moderationOnly =
    access.isModerator &&
    permissions.every((permission) => permission === "property.moderate");
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    user.email ||
    (moderationOnly ? "Moderator" : "Administrator");

  return (
    <div className="workspace-shell admin-shell">
      {navigationOpen && (
        <button
          type="button"
          className="admin-navigation-backdrop"
          aria-label="Close administrator navigation"
          onClick={() => setNavigationOpen(false)}
        />
      )}
      <aside
        className={`workspace-sidebar admin-sidebar ${navigationOpen ? "is-open" : ""}`}
        id="admin-navigation-drawer"
      >
        <Link
          className="workspace-brand"
          href="/admin"
          aria-label="Admin overview"
        >
          <span className="workspace-brand-mark">
            <Shield size={20} aria-hidden="true" />
          </span>
          <span>
            Get Keja
            <small>
              {moderationOnly ? "CENTRAL MANAGEMENT" : "ADMINISTRATION"}
            </small>
          </span>
        </Link>
        <p className="workspace-nav-label">Workspace</p>
        <nav
          className="workspace-navigation"
          aria-label="Administrator navigation"
        >
          {visibleNavigation.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href ||
              (href !== "/admin" && pathname.startsWith(`${href}/`));
            return (
              <Link
                className={`workspace-nav-link ${active ? "workspace-nav-link-active" : ""}`}
                href={href}
                key={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setNavigationOpen(false)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
                {active && <span className="workspace-active-mark" />}
              </Link>
            );
          })}
        </nav>
        <div className="workspace-sidebar-bottom">
          <div className="workspace-user">
            <span className="workspace-avatar">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="workspace-user-copy">
              <strong>{displayName}</strong>
              <small>{moderationOnly ? "Moderator" : "Administrator"}</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="workspace-main">
        <WorkspaceTopbar
          label={
            moderationOnly ? "Central management" : "Platform administration"
          }
          roleLabel={moderationOnly ? "Moderator" : "Administrator"}
          canSearchUsers={permissions.includes("admin.users.view")}
          navigationOpen={navigationOpen}
          onToggleNavigation={() => setNavigationOpen((open) => !open)}
        />
        {exportHref && (
          <div className="workspace-export-quick">
            <Link
              href={exportHref}
              className="workspace-button workspace-button-secondary"
              onClick={(event) => {
                event.preventDefault();
                if (!exportReport) return;
                const source = new URLSearchParams(window.location.search);
                const target = new URLSearchParams({ report: exportReport });
                for (const key of exportFiltersForReport(exportReport)) {
                  const value = source.get(key);
                  if (value) {
                    target.set(
                      key,
                      key === "fromDate" || key === "toDate"
                        ? value.slice(0, 10)
                        : value,
                    );
                  }
                }
                router.push(`/admin/exports?${target.toString()}`);
              }}
            >
              <Download size={15} aria-hidden="true" />
              Export this module
            </Link>
          </div>
        )}
        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}

export function WorkspaceTopbar({
  label,
  roleLabel,
  canSearchUsers = false,
  navigationOpen = false,
  onToggleNavigation,
}: {
  label: string;
  roleLabel: string;
  canSearchUsers?: boolean;
  navigationOpen?: boolean;
  onToggleNavigation?: () => void;
}) {
  const { user, logout, logoutAll } = useAuth();
  const router = useRouter();
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.email ||
    roleLabel;
  const navigationKind = roleLabel === "Moderator" ? "moderator" : "admin";
  const [userSearch, setUserSearch] = useState("");
  const leaveWorkspace = async (endSession: () => Promise<void>) => {
    await endSession();
    router.replace("/login");
  };
  const submitUserSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = userSearch.trim();
    router.push(
      query
        ? `/admin/users?search=${encodeURIComponent(query)}`
        : "/admin/users",
    );
  };

  return (
    <header className="workspace-topbar">
      {onToggleNavigation && (
        <button
          type="button"
          className={`${navigationKind}-navigation-toggle`}
          aria-label={
            navigationOpen
              ? `Close ${navigationKind === "admin" ? "administrator" : "moderator"} navigation`
              : `Open ${navigationKind === "admin" ? "administrator" : "moderator"} navigation`
          }
          aria-controls={`${navigationKind}-navigation-drawer`}
          aria-expanded={navigationOpen}
          onClick={onToggleNavigation}
        >
          {navigationOpen ? (
            <X size={19} aria-hidden="true" />
          ) : (
            <Menu size={19} aria-hidden="true" />
          )}
        </button>
      )}
      {canSearchUsers ? (
        <form
          className="admin-global-search"
          role="search"
          onSubmit={submitUserSearch}
        >
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search administrator user records"
            placeholder="Search users by name or email"
            value={userSearch}
            onChange={(event) => setUserSearch(event.target.value)}
          />
          <span aria-hidden="true">Users</span>
          <button type="submit">Search</button>
        </form>
      ) : (
        <span>{label}</span>
      )}
      <div className="workspace-topbar-actions">
        <span className="workspace-secure-label">
          <Shield size={14} aria-hidden="true" /> Secure workspace
        </span>
        <details className="workspace-account-menu">
          <summary aria-label={`${displayName}, ${roleLabel} account menu`}>
            <span className="workspace-avatar">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="workspace-account-copy">
              <strong>{displayName}</strong>
              <small>{roleLabel}</small>
            </span>
            <ChevronDown
              aria-hidden="true"
              size={14}
              className="workspace-menu-chevron"
            />
          </summary>
          <div className="workspace-account-popover">
            <button type="button" onClick={() => void leaveWorkspace(logout)}>
              <LogOut size={15} aria-hidden="true" /> Log out
            </button>
            <button
              type="button"
              onClick={() => void leaveWorkspace(logoutAll)}
            >
              <KeyRound size={15} aria-hidden="true" /> Log out all devices
            </button>
          </div>
        </details>
      </div>
    </header>
  );
}

export function WorkspaceHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="workspace-heading">
      <div>
        <p className="workspace-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="workspace-description">{description}</p>}
      </div>
      {action && (
        <Link
          href={action.href}
          className="workspace-button workspace-button-secondary"
        >
          <ClipboardList size={16} aria-hidden="true" /> {action.label}
        </Link>
      )}
    </div>
  );
}

export function WorkspaceError({ message }: { message: string }) {
  return (
    <div className="workspace-error" role="alert">
      <strong>Could not load this information</strong>
      <p>{message}</p>
    </div>
  );
}

export function WorkspaceEmpty({ message }: { message: string }) {
  return <div className="workspace-empty">{message}</div>;
}

export function WorkspaceLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="workspace-inline-link">
      {children} <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
}
