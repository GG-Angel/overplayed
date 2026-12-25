import type { ReactNode } from "react";
import { ProtectedRoute } from "@/features/session/auth/ProtectedRoute";

type ProtectedLayoutProps = {
  children: ReactNode;
};

const ProtectedLayout = ({ children }: ProtectedLayoutProps) => (
  <ProtectedRoute>{children}</ProtectedRoute>
);

export default ProtectedLayout;
