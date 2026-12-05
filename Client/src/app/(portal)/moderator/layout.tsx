"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function ModeratorCompatibilityLayout() {
  return (
    <Suspense
      fallback={
        <div className="workspace-loading">Redirecting to Central Admin…</div>
      }
    >
      <ModeratorCompatibilityRedirect />
    </Suspense>
  );
}

function ModeratorCompatibilityRedirect() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const destination = pathname
      .replace(/^\/moderator\/dashboard$/, "/admin/moderation")
      .replace(/^\/moderator\/listings$/, "/admin/moderation/listings")
      .replace(
        /^\/moderator\/listings\/([^/]+)\/history$/,
        "/admin/moderation/listings/$1/history",
      )
      .replace(
        /^\/moderator\/listings\/([^/]+)$/,
        "/admin/moderation/listings/$1",
      )
      .replace(/^\/moderator\/history$/, "/admin/moderation/history")
      .replace(/^\/moderator\/profile$/, "/admin/moderation/profile")
      .replace(/^\/moderator\/reports$/, "/admin/moderation/listings")
      .replace(/^\/moderator$/, "/admin/moderation");
    router.replace(destination);
  }, [pathname, router]);

  return <div className="workspace-loading">Redirecting to Central Admin…</div>;
}
