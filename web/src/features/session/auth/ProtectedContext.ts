import { createContext, useContext } from "react";
import type { CurrentUserResponse } from "@/api/generated/model";

interface ProtectedRouteContext {
  user: CurrentUserResponse;
}

export const ProtectedContext = createContext<ProtectedRouteContext | null>(null);

export const useProtectedContext = () => {
  const context = useContext(ProtectedContext);
  if (!context) {
    throw new Error(
      `${useProtectedContext.name} must be used inside a ${ProtectedContext.Provider.name}`
    );
  }
  return context;
};
