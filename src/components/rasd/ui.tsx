import { Link } from "@tanstack/react-router";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { num } from "@/lib/rasd/format";

const BTN = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border border-border bg-card text-foreground hover:bg-sage-soft",
  off: "bg-muted text-muted-foreground cursor-not-allowed",
};

export const btnClass = (variant: keyof typeof BTN = "primary", className?: string) =>
  cn(
    "inline-flex min-h-12 items-center justify-center rounded-xl px-8 py-2.5 text-[15px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    BTN[variant],
    className,
  );

export function Btn({
  variant = "primary",
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" }) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={btnClass(disabled ? "off" : variant, className)}
      {...rest}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-border bg-card p-5", className)}>{children}</section>;
}

/** Status card; the tone is kept for callers, both tones share the same light border in the current design. */
export function EdgeCard({
  className,
  children,
}: {
  tone?: "sage" | "amber";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-border bg-card p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function Muted({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-sm leading-7 text-muted-foreground", className)}>{children}</p>;
}

const STEPS = [
  { to: "/", label: "الملفات" },
  { to: "/mapping", label: "مطابقة الحقول" },
  { to: "/quality", label: "جودة البيانات" },
  { to: "/preview", label: "المعاينة والاعتماد" },
] as const;

export function StepBar({ current, reached }: { current: number; reached: number }) {
  return (
    <ol className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-2 sm:grid-cols-4">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const body = (
          <>
            <span>{num(n)}</span>
            <span className="truncate">{s.label}</span>
          </>
        );
        const cls = cn(
          "flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm",
          n === current
            ? "bg-primary font-bold text-primary-foreground"
            : n <= reached
              ? "border border-border bg-card text-foreground"
              : "bg-secondary text-muted-foreground",
        );
        return (
          <li key={s.to} className="min-w-0">
            {n !== current && n <= reached ? (
              <Link to={s.to} className={cn(cls, "hover:text-foreground")}>
                {body}
              </Link>
            ) : (
              <div className={cls} aria-current={n === current ? "step" : undefined}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Bottom action row: main action first, a note beside it, secondary actions at the far end. */
export function Actions({ main, note, end }: { main: ReactNode; note?: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      {main}
      {note ? <p className="min-w-0 flex-1 text-sm leading-7 text-muted-foreground">{note}</p> : <span className="flex-1" />}
      {end}
    </div>
  );
}

export function StateBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-secondary p-5">
      <h3 className="font-bold">{title}</h3>
      <div className="mt-2 space-y-3 text-sm leading-7 text-muted-foreground">{children}</div>
    </div>
  );
}

export function NoData() {
  return (
    <Card>
      <StateBox title="لا توجد بيانات للتحليل بعد">
        <p>ارفع الملفات، وراجع المطابقة والجودة، ثم اعتمد البيانات. لا تظهر مؤشرات أو توصيات قبل ذلك.</p>
        <Link to="/" className={btnClass("primary")}>
          استيراد البيانات
        </Link>
      </StateBox>
    </Card>
  );
}
