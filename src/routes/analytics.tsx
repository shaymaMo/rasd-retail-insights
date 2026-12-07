import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/rasd/AppShell";
import { Card, Muted, NoData } from "@/components/rasd/ui";
import { useRasd } from "@/lib/rasd/store";

const TITLE = "لوحة التحليلات — رَصْد";
const DESC = "تحليلات المبيعات والمخزون والمنتجات الأكثر والأقل مبيعًا من بيانات متجرك المعتمدة.";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  const { approved } = useRasd();
  return (
    <AppShell title="لوحة التحليلات" subtitle="نتائج مبنية على البيانات المعتمدة" active="analytics">
      {approved ? (
        <Card>
          <h2 className="text-lg font-bold">لوحة التحليلات قيد الإكمال</h2>
          <Muted className="mt-2">اعتُمدت البيانات وحُسبت مؤشراتها، لكن عرض هذه الشاشة لم يكتمل بعد.</Muted>
        </Card>
      ) : (
        <NoData />
      )}
    </AppShell>
  );
}
