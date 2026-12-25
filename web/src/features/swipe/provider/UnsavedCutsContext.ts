import { createContext, useContext } from "react";
import UnsavedCutsProvider from "./UnsavedCutsProvider";

export type UnsavedCutsContextValues = {
  setHasUnsavedCuts: (hasUnsavedCuts: boolean) => void;
  leave: (navigate: () => void) => void;
};

export const UnsavedCutsContext = createContext<UnsavedCutsContextValues | null>(null);

export const useUnsavedCuts = (): UnsavedCutsContextValues => {
  const context = useContext(UnsavedCutsContext);
  if (!context) {
    throw new Error(`${useUnsavedCuts.name} must be used inside an ${UnsavedCutsProvider.name}`);
  }
  return context;
};
