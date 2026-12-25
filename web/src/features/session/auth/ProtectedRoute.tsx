import { useEffect, useMemo, useRef } from "react";
import { Outlet } from "react-router-dom";
import ErrorState from "@/components/states/ErrorState";
import LoadingState from "@/components/states/LoadingState";
import { ProtectedContext } from "./ProtectedContext";
import useAuth from "./useAuth";

export const ProtectedRoute = () => {
  const { user, isError, isLoading, isUnauthorized, login } = useAuth();

  const contextValue = useMemo(() => {
    if (!user) return null;
    return { user };
  }, [user]);

  const hasStartedLogin = useRef(false);

  useEffect(() => {
    if (!isUnauthorized || hasStartedLogin.current) return;
    hasStartedLogin.current = true;
    login();
  }, [isUnauthorized, login]);

  if (isError) return <ErrorState message="Login required" />;
  if (isLoading) return <LoadingState message="Verifying user..." />;
  if (isUnauthorized) return <LoadingState message="Redirecting to login..." />;
  if (!user) return <LoadingState message="Loading user..." />;

  return (
    <ProtectedContext.Provider value={contextValue}>
      <Outlet />
    </ProtectedContext.Provider>
  );
};
