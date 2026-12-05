import type { ReactNode } from "react";
import { AuthProvider } from "@/providers/auth-provider";

export default function InternalPortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthProvider>{children}</AuthProvider>;
}
