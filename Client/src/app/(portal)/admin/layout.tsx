import { Suspense } from "react";
import type { ReactNode } from "react";
import { AdminLayout } from "@/components/admin-workspace";

export default function AdministratorLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="workspace-loading">
          Loading administrator workspace…
        </div>
      }
    >
      <AdminLayout>{children}</AdminLayout>
    </Suspense>
  );
}
