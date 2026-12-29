"use client";

import { type ReactNode, useEffect, useMemo, useRef } from "react";
import ErrorState from "@/components/states/ErrorState";
import LoadingState from "@/components/states/LoadingState";
import { ProtectedContext } from "./ProtectedContext";
import useAuth from "./useAuth";

interface ProtectedRouteProps {
  children: ReactNode;
}

export const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, isError, isLoading, isUnauthorized, isLoggingOut, login } = useAuth();

  const contextValue = useMemo(() => {
    if (!user) {
      return null;
    }
    return { user };
  }, [user]);

  const canStartLogin = useRef(true);

  useEffect(() => {
    if (isLoggingOut) {
      canStartLogin.current = false;
    }
    if (!isUnauthorized || !canStartLogin.current) {
      return;
    }
    canStartLogin.current = false;
    void login();
  }, [isLoggingOut, isUnauthorized, login]);

  if (isError) {
    return <ErrorState message="Failed to Load Your Account" />;
  }
  if (isLoading) {
    return <LoadingState message="Verifying user..." />;
  }
  if (isUnauthorized) {
    return <LoadingState message="Redirecting to login..." />;
  }
  if (!user) {
    return <LoadingState message="Loading user..." />;
  }

  return <ProtectedContext.Provider value={contextValue}>{children}</ProtectedContext.Provider>;
};
