import { Key, ListMusic, Scissors } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useListPlaylists } from "@/api/generated/playlists";
import { useGetGlobalSwipeStats } from "@/api/generated/stats";
import Button from "@/components/ui/buttons/Button";
import Skeleton from "@/components/ui/Skeleton";
import SpotifyIcon from "@/components/ui/SpotifyIcon";
import useAuth from "@/features/session/auth/useAuth";
import { LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { loadFromStorage, saveToStorage, storageKeys } from "@/lib/storage";

const Tagline = () => (
  <p className="text-muted text-lg">
    Tinder for your Spotify playlists. Right to keep, left to cut.
  </p>
);

const CallToActionSkeleton = () => (
  <>
    <Tagline />
    <Skeleton className="h-10 w-44" />
  </>
);

interface VisitorCallToActionProps {
  onLogIn: () => void;
}

const VisitorCallToAction = ({ onLogIn }: VisitorCallToActionProps) => {
  const router = useRouter();
  const [hasRequestedAccess, setHasRequestedAccess] = useState(false);

  useEffect(() => {
    setHasRequestedAccess(loadFromStorage(localStorage, storageKeys.hasRequestedAccess, false));
  }, []);

  return (
    <>
      <Tagline />
      <div className="flex flex-wrap justify-center gap-3 md:justify-start">
        {hasRequestedAccess ? (
          <Button icon={SpotifyIcon} size="lg" onClick={onLogIn}>
            Log in with Spotify
          </Button>
        ) : null}
        <Button
          icon={Key}
          size="lg"
          variant={hasRequestedAccess ? "secondary" : "primary"}
          onClick={() => router.push("/access")}
        >
          Request Access
        </Button>
      </div>
    </>
  );
};

const UserCallToAction = () => {
  const router = useRouter();
  const { data: metrics, isLoading: isLoadingMetrics } = useGetGlobalSwipeStats();
  const { data: playlists, isLoading: isLoadingPlaylists } = useListPlaylists();

  useEffect(() => saveToStorage(localStorage, storageKeys.hasRequestedAccess, true), []);

  if (isLoadingMetrics || isLoadingPlaylists) {
    return <CallToActionSkeleton />;
  }

  const largestPlaylist = playlists
    ?.filter((playlist) => playlist.id !== LIKED_SONGS_PLAYLIST_ID && playlist.tracks.total > 0)
    .sort((a, b) => b.tracks.total - a.tracks.total)
    .at(0);

  if (!largestPlaylist || !metrics) {
    return (
      <>
        <Tagline />
        <Button icon={SpotifyIcon} size="lg" onClick={() => router.push("/playlists")}>
          View your playlists
        </Button>
      </>
    );
  }

  const { id, name, tracks } = largestPlaylist;

  return (
    <>
      <p className="text-muted text-lg wrap-anywhere">
        <span className="text-foreground">{name}</span> has {tracks.total.toLocaleString()} tracks.
        You could probably cut {Math.round(tracks.total * metrics.cut_rate).toLocaleString()}.
      </p>
      <div className="flex flex-wrap justify-center gap-3 md:justify-start">
        <Button icon={Scissors} size="lg" onClick={() => router.push(`/playlists/${id}/swipe`)}>
          Clean up this playlist
        </Button>
        <Button
          icon={ListMusic}
          size="lg"
          variant="tertiary"
          onClick={() => router.push("/playlists")}
        >
          Pick another playlist
        </Button>
      </div>
    </>
  );
};

const CallToAction = () => {
  const { user, isLoading, login } = useAuth();

  if (isLoading) {
    return <CallToActionSkeleton />;
  }

  return user ? <UserCallToAction /> : <VisitorCallToAction onLogIn={login} />;
};

export default CallToAction;
