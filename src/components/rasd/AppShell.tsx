import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useRasd } from "@/lib/rasd/store";

const NAV = [
  { to: "/", label: "البيانات", id: "data" },
  { to: "/analytics", label: "لوحة التحليلات", id: "analytics" },
  { to: "/recommendations", label: "التوصيات", id: "recommendations" },
  { to: "/assistant", label: "المساعد الذكي", id: "assistant" },
] as const;

export type NavId = (typeof NAV)[number]["id"];

export function AppShell({
  title,
  subtitle,
  crumb,
  active,
  children,
}: {
  title: string;
  subtitle: string;
  crumb?: string | undefined;
  active: NavId;
  children: ReactNode;
}) {
  const { approved } = useRasd();
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0">
        <div className="flex items-baseline gap-3 px-5 pt-5 md:block md:px-5 md:pt-9">
          <p className="rasd-logo text-2xl font-bold">رَصْد</p>
          <p className="text-sm tracking-wide md:mt-4">RASD</p>
        </div>
        <nav aria-label="أقسام رَصْد" className="flex gap-1 overflow-x-auto px-3 py-3 md:mt-6 md:flex-col md:gap-2 md:px-5">
          {NAV.map((n) => (
            <Link
              key={n.id}
              to={n.to}
              aria-current={n.id === active ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-xl px-3 py-3 text-sm transition-colors",
                n.id === active
                  ? "bg-sidebar-primary font-bold text-sidebar-primary-foreground"
                  : "hover:bg-sidebar-accent",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <p className="hidden px-5 text-sm leading-6 md:block">
          {approved ? "فهم البيانات وتوحيدها قبل التحليل" : "تظهر النتائج بعد اعتماد البيانات."}
        </p>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="border-b border-border bg-card px-5 py-6 md:px-8">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold md:text-[30px] md:leading-tight">{title}</h1>
              <p className="mt-3 text-sm text-muted-foreground">{subtitle}</p>
            </div>
            {crumb ? <p className="text-sm text-muted-foreground">{crumb}</p> : null}
          </div>
        </header>
        <main className="mx-auto max-w-[1200px] space-y-5 px-4 py-6 md:px-10">{children}</main>
      </div>
    </div>
  );
}
