import { ChartLine, ExternalLink, LogOut, Settings, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import Button from "@/components/ui/buttons/Button";
import Dropdown from "@/components/ui/dropdown/Dropdown";
import DropdownMenu from "@/components/ui/dropdown/DropdownMenu";
import DropdownMenuButton from "@/components/ui/dropdown/DropdownMenuButton";
import DropdownMenuDivider from "@/components/ui/dropdown/DropdownMenuDivider";
import DropdownMenuItem from "@/components/ui/dropdown/DropdownMenuItem";
import Skeleton from "@/components/ui/Skeleton";
import { Spinner } from "@/components/ui/Spinner";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import { openExternalUrl } from "@/lib/utils";
import useAuth from "../auth/useAuth";
import Avatar from "./Avatar";
import DropdownAccessStatusItem from "./DropdownAccessStatusItem";

const UserMenu = () => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const { user, isLoading, login, logout, isLoggingOut } = useAuth();
  const router = useRouter();
  const leave = useUnsavedCutsStore((state) => state.leave);
  const openSettings = useSettingsStore((state) => state.open);

  const handleLogout = useCallback(() => {
    router.push("/");
    logout();
  }, [logout, router]);

  if (isLoading) {
    return <Skeleton className="size-8 rounded-full" />;
  }

  if (!user) {
    return (
      <Button variant="secondary" onClick={login}>
        Log in
      </Button>
    );
  }

  const LogOutButtonIcon = isLoggingOut ? Spinner : LogOut;

  return (
    <Dropdown
      trigger={<Avatar user={user} onClick={() => setIsDropdownOpen((prev) => !prev)} />}
      open={isDropdownOpen}
      setOpen={setIsDropdownOpen}
      align="right"
      offset="md"
      className="h-8"
    >
      <DropdownMenu>
        <DropdownMenuItem className="flex-col items-start gap-0.5">
          <span className="w-full truncate font-medium">{user.display_name}</span>
          <span className="text-muted w-full truncate text-xs">{user.email}</span>
        </DropdownMenuItem>
        <DropdownAccessStatusItem />
        <DropdownMenuDivider />
        <DropdownMenuButton onClick={() => openExternalUrl(user.external_urls.spotify)}>
          <User />
          Profile
          <ExternalLink className="ml-auto opacity-50" />
        </DropdownMenuButton>
        <DropdownMenuButton
          onClick={() => {
            setIsDropdownOpen(false);
            leave(() => router.push("/statistics"));
          }}
        >
          <ChartLine />
          Statistics
        </DropdownMenuButton>
        <DropdownMenuButton
          onClick={() => {
            setIsDropdownOpen(false);
            openSettings();
          }}
        >
          <Settings />
          Settings
        </DropdownMenuButton>
        <DropdownMenuDivider />
        <DropdownMenuButton tone="destructive" onClick={handleLogout}>
          <LogOutButtonIcon />
          Log out
        </DropdownMenuButton>
      </DropdownMenu>
    </Dropdown>
  );
};

export default UserMenu;
