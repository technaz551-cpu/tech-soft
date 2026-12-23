"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const MENU = [
  {
    kind: "page",
    label: "Dashboard",
    href: "/dashboard",
    icon: "M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  },
  {
    kind: "menu",
    id: "payroll",
    label: "Payroll",
    icon: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M17 11h6",
    items: [
      { label: "Employees", href: "/employees" },
      { label: "Attendance", href: "/attendance" },
      { label: "Salaries", href: "/salaries" },
    ],
  },
  {
    kind: "menu",
    id: "account",
    label: "Account",
    icon: "M4 7h16v12H4zM4 11h16M8 15h4",
    items: [
      { label: "Income", href: "/income" },
      { label: "Expenses", href: "/expenses" },
      { label: "Budget", href: "/budget" },
      { label: "Directors", href: "/directors" },
      { label: "Out", href: "/out" },
    ],
  },
  {
    kind: "menu",
    id: "reports",
    label: "Reports",
    icon: "M4 19V5M4 19h16M8 15l3-3 2 2 5-6",
    items: [
      { label: "Employee Attendance", href: "/reports/employee-attendance" },
      { label: "Income Report", href: "/reports/income-report" },
    ],
  },
  {
    kind: "menu",
    id: "settings",
    label: "Settings",
    icon: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
    items: [
      { label: "Attendance & Salary Policy", href: "/settings/attendance-salary-policy" },
      { label: "Holidays", href: "/settings/holidays" },
      { label: "Organization Settings", href: "/settings/organization" },
      { label: "Letter Templates", href: "/settings/letter-templates" },
    ],
  },
];

const PAGE_META = [
  {
    test: (path) => path === "/dashboard",
    title: "Dashboard",
    subtitle: "Today’s overview and quick insights",
  },
  {
    test: (path) => path === "/employees",
    title: "Employees",
    subtitle: "Add, update, and remove staff records",
  },
  {
    test: (path) => path === "/employees/new",
    title: "Add employee",
    subtitle: "Create a staff record for payroll and attendance",
  },
  {
    test: (path) => /^\/employees\/[^/]+\/edit$/.test(path),
    title: "Edit employee",
    subtitle: "Update contact details, role, and employment status",
  },
  {
    test: (path) => path.startsWith("/employees/"),
    title: "Employee details",
    subtitle: "Profile, employment details, and recent attendance",
  },
  {
    test: (path) => path === "/attendance",
    title: "Attendance",
    subtitle: "Pick a date, mark people in bulk, then save or update a row",
  },
  {
    test: (path) => path === "/salaries",
    title: "Salaries",
    subtitle: "Monthly salary payments for employees",
  },
  {
    test: (path) => path.startsWith("/income/"),
    title: "Income details",
    subtitle: "Saved income record",
  },
  {
    test: (path) => path === "/income",
    title: "Income",
    subtitle: "Money coming into the account",
  },
  {
    test: (path) => path.startsWith("/expenses/"),
    title: "Expense details",
    subtitle: "Saved expense record",
  },
  {
    test: (path) => path === "/expenses",
    title: "Expenses",
    subtitle: "Money spent by the business",
  },
  {
    test: (path) => path.startsWith("/budget/"),
    title: "Budget details",
    subtitle: "Saved budget record",
  },
  {
    test: (path) => path === "/budget",
    title: "Budget",
    subtitle: "Planned spending and limits",
  },
  {
    test: (path) => path === "/directors",
    title: "Directors",
    subtitle: "Company directors and ownership share",
  },
  {
    test: (path) => path.startsWith("/directors/"),
    title: "Director details",
    subtitle: "Full director record",
  },
  {
    test: (path) => path === "/out",
    title: "Out",
    subtitle: "Outgoing payments and transfers",
  },
  {
    test: (path) => path === "/reports/employee-attendance",
    title: "Employee attendance",
    subtitle: "Attendance history across the team",
  },
  {
    test: (path) => path === "/reports/income-report",
    title: "Income report",
    subtitle: "Income totals and breakdowns",
  },
  {
    test: (path) => path === "/settings/attendance-salary-policy",
    title: "Attendance & Salary Policy",
    subtitle: "How attendance is counted and how salary is paid",
  },
  {
    test: (path) => path === "/settings/holidays",
    title: "Holidays",
    subtitle: "Paid and unpaid holidays",
  },
  {
    test: (path) => path === "/settings/organization",
    title: "Organization Settings",
    subtitle: "Company profile, currency, and date settings",
  },
  {
    test: (path) => path === "/settings/letter-templates",
    title: "Letter Templates",
    subtitle: "Edit employee letter templates",
  },
];

function pathMatches(pathname, href) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isChildActive(pathname, items) {
  return items.some((item) => pathMatches(pathname, item.href));
}

export default function MainLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuExpand, setMenuExpand] = useState({ mode: "route", openId: null });
  const page = PAGE_META.find((item) => item.test(pathname)) || {
    title: "Technaz",
    subtitle: "Admin workspace",
  };

  const compactTitle =
    pathname === "/income" ||
    pathname === "/expenses" ||
    pathname === "/budget" ||
    pathname === "/directors" ||
    pathname === "/out" ||
    pathname === "/reports/employee-attendance" ||
    pathname === "/reports/income-report" ||
    pathname === "/salaries";

  useEffect(() => {
    setMenuExpand({ mode: "route", openId: null });
  }, [pathname]);

  function toggleMenu(id, items) {
    setMenuExpand((prev) => {
      const routeOpen = isChildActive(pathname, items);
      if (prev.mode === "route") {
        if (routeOpen) return { mode: "manual", openId: null };
        return { mode: "manual", openId: id };
      }
      if (prev.openId === id) return { mode: "manual", openId: null };
      return { mode: "manual", openId: id };
    });
  }

  function isMenuOpen(id, items) {
    if (menuExpand.mode === "manual") return menuExpand.openId === id;
    return isChildActive(pathname, items);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-theme-border bg-sidebar">
        <div className="border-b border-theme-border px-5 py-5">
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
            Technaz
          </p>
          <p className="mt-1 text-lg font-semibold text-foreground">Admin</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {MENU.map((entry) => {
            if (entry.kind === "page") {
              const isActive = pathname === entry.href;
              return (
                <Link
                  key={entry.href}
                  href={entry.href}
                  className={
                    isActive
                      ? "flex w-full items-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-white"
                      : "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-primary/10"
                  }
                >
                  <NavIcon path={entry.icon} />
                  {entry.label}
                </Link>
              );
            }

            const childActive = isChildActive(pathname, entry.items);
            const open = isMenuOpen(entry.id, entry.items);

            return (
              <div key={entry.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => toggleMenu(entry.id, entry.items)}
                  aria-expanded={open}
                  className={navButtonClass(false, childActive)}
                >
                  <span className="flex items-center gap-2">
                    <NavIcon path={entry.icon} />
                    {entry.label}
                  </span>
                  <Chevron open={open} />
                </button>
                {open ? (
                  <div className="ml-4 flex flex-col gap-1 border-l border-theme-border py-1 pl-2">
                    {entry.items.map((item) => {
                      const isActive = pathMatches(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={
                            isActive
                              ? "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
                              : "rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-primary/10 hover:text-foreground"
                          }
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-theme-border bg-background px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {compactTitle ? (
              <h1 className="truncate text-base font-semibold text-foreground">
                {page.title}
              </h1>
            ) : (
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold text-foreground">
                  {page.title}
                </h1>
                <p className="truncate text-sm text-muted">{page.subtitle}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground transition hover:bg-primary/10 disabled:opacity-60"
          >
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </header>
        <div className="flex-1 p-6">{children}</div>
      </div>
    </div>
  );
}

function navButtonClass(isActive, parentActive = false) {
  if (isActive) {
    return "flex items-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-white";
  }
  if (parentActive) {
    return "flex w-full items-center justify-between rounded-lg bg-primary/15 px-3 py-2.5 text-sm font-semibold text-foreground";
  }
  return "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-primary/10";
}

function NavIcon({ path }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  );
}

function Chevron({ open }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 shrink-0 transition ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
    </svg>
  );
}