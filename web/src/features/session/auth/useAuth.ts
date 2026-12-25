import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getLoginUrl, useLogout } from "@/api/generated/auth";
import { getListPlaylistsQueryKey } from "@/api/generated/playlists";
import { getGetUserSwipeStatsQueryKey } from "@/api/generated/stats";
import { getGetCurrentUserQueryKey, useGetCurrentUser } from "@/api/generated/users";
import { useAuthContext } from "./AuthContext";

const useAuth = () => {
  const { data: user, isLoading, error } = useGetCurrentUser();
  const { setHasRequestedAccess } = useAuthContext();
  const queryClient = useQueryClient();

  const login = useCallback(() => {
    window.addEventListener("pagehide", () => {
      setHasRequestedAccess(true);
    });

    window.location.href = getLoginUrl();
  }, [setHasRequestedAccess]);

  const { mutate: logout, isPending: isLoggingOut } = useLogout({
    mutation: {
      onSettled: () =>
        Promise.all(
          [
            getGetCurrentUserQueryKey(),
            getListPlaylistsQueryKey(),
            getGetUserSwipeStatsQueryKey(),
          ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
        ),
    },
  });

  const isUnauthorized = error?.status === 401;
  const isError = error !== null && !isUnauthorized;

  return { user, isLoading, isError, isUnauthorized, login, logout, isLoggingOut };
};

export default useAuth;
