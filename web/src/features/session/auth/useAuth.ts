import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getListPlaylistsQueryKey } from "@/api/generated/playlists";
import { getGetUserSwipeStatsQueryKey } from "@/api/generated/stats";
import { getGetCurrentUserQueryKey, useGetCurrentUser } from "@/api/generated/users";
import { LOGIN_ERROR_PATH } from "@/lib/constants";
import { authClient } from "./authClient";

const LOGOUT_MUTATION_KEY = ["logout"];

const useAuth = () => {
  const { data: user, isLoading, isLoadingError, error } = useGetCurrentUser();
  const queryClient = useQueryClient();

  const login = useCallback(async () => {
    const { error: loginError } = await authClient.signIn
      .social({ provider: "spotify", callbackURL: "/", errorCallbackURL: LOGIN_ERROR_PATH })
      .catch((reason: unknown) => ({ error: reason }));
    if (loginError) {
      window.location.assign(LOGIN_ERROR_PATH);
    }
  }, []);

  const { mutate: logout } = useMutation({
    mutationKey: LOGOUT_MUTATION_KEY,
    mutationFn: () => authClient.signOut(),
    onSettled: () =>
      Promise.all(
        [
          getGetCurrentUserQueryKey(),
          getListPlaylistsQueryKey(),
          getGetUserSwipeStatsQueryKey(),
        ].map((queryKey) => queryClient.resetQueries({ queryKey }))
      ),
  });
  const isLoggingOut = useIsMutating({ mutationKey: LOGOUT_MUTATION_KEY }) > 0;

  const isUnauthorized = error?.status === 401;
  const isError = isLoadingError && !isUnauthorized;

  return { user, isLoading, isError, isUnauthorized, login, logout, isLoggingOut };
};

export default useAuth;
