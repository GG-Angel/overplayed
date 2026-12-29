import { SkipForward } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useGetPlaylist } from "@/api/generated/playlists";
import { extractPlaylistCoverUrl } from "@/components/playlist/cover";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import Image from "./Image";
import Skeleton from "./Skeleton";

const LogoPlaylistCrumb = ({ playlistId }: { playlistId: string }) => {
  const { data: playlist, isLoading } = useGetPlaylist(playlistId);

  if (!isLoading && !playlist) {
    return null;
  }

  return (
    <span className="text-muted inline-flex min-w-0 items-center gap-1.5">
      <span>/</span>
      {playlist ? (
        <>
          <Image
            alt={playlist.name}
            src={extractPlaylistCoverUrl(playlist)}
            className="aspect-square size-5 rounded object-cover"
          />
          <span className="truncate">{playlist.name}</span>
        </>
      ) : (
        <Skeleton className="h-5 w-24" />
      )}
    </span>
  );
};

const Logo = () => {
  const { playlistId } = useParams<{ playlistId?: string }>();
  const router = useRouter();
  const leave = useUnsavedCutsStore((state) => state.leave);

  return (
    <Link
      href="/"
      onNavigate={(event) => {
        event.preventDefault();
        leave(() => router.push("/"));
      }}
      aria-label="Overplayed - Navigate Home"
      className="phone-landscape:max-w-[calc(50%-8.5rem)] inline-flex h-9 items-center gap-1.5 overflow-hidden select-none"
    >
      <SkipForward className="text-primary shrink-0" />
      <span className="phone-landscape:hidden hidden text-lg font-semibold sm:block">
        Overplayed
      </span>
      {playlistId ? <LogoPlaylistCrumb playlistId={playlistId} /> : null}
    </Link>
  );
};

export default Logo;
