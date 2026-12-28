import { ChartLine, ExternalLink, LogOut, Settings, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import Button from "@/components/ui/buttons/Button";
import Dropdown from "@/components/ui/dropdown/Dropdown";
import DropdownMenu from "@/components/ui/dropdown/DropdownMenu";
import DropdownMenuButton from "@/components/ui/dropdown/DropdownMenuButton";
import DropdownMenuDivider from "@/components/ui/dropdown/DropdownMenuDivider";
import DropdownMenuItem from "@/components/ui/dropdown/DropdownMenuItem";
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
    return (
      <div className="flex items-center justify-center size-8">
        <Spinner size="sm" />
      </div>
    );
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
      className="h-8"
    >
      <DropdownMenu className="w-64">
        <DropdownMenuItem className="flex-col items-start gap-0.5 [&>span]:w-full [&>span]:truncate">
          <span className="font-medium">{user.display_name}</span>
          <span className="text-xs text-muted">{user.email}</span>
        </DropdownMenuItem>
        <DropdownAccessStatusItem />
        <DropdownMenuDivider />
        <DropdownMenuButton onClick={() => openExternalUrl(user.external_urls.spotify)}>
          <User className="size-4.5" />
          Profile
          <ExternalLink className="size-4 ml-auto opacity-50" />
        </DropdownMenuButton>
        <DropdownMenuButton onClick={() => leave(() => router.push("/statistics"))}>
          <ChartLine className="size-4.5" />
          Statistics
        </DropdownMenuButton>
        <DropdownMenuButton
          onClick={() => {
            setIsDropdownOpen(false);
            openSettings();
          }}
        >
          <Settings className="size-4.5" />
          Settings
        </DropdownMenuButton>
        <DropdownMenuDivider />
        <DropdownMenuButton onClick={handleLogout} className="text-destructive">
          <LogOutButtonIcon className="size-4.5" />
          Log out
        </DropdownMenuButton>
      </DropdownMenu>
    </Dropdown>
  );
};

export default UserMenu;
