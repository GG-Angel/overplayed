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

  if (isLoading) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted">
        <span>/</span>
        <Skeleton className="w-24 h-5" />
      </span>
    );
  }
  if (!playlist) return null;

  const coverUrl = extractPlaylistCoverUrl(playlist);

  return (
    <span className="inline-flex items-center gap-1.5 text-muted min-w-0">
      <span>/</span>
      <Image
        alt={playlist.name}
        src={coverUrl}
        className="aspect-square object-cover size-5 rounded"
      />
      <span className="truncate">{playlist.name}</span>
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
      className="inline-flex items-center gap-1.5 h-9 select-none overflow-hidden phone-landscape:max-w-[calc(50%-8.5rem)]"
    >
      <SkipForward className="text-primary shrink-0" />
      <span className="text-lg font-semibold hidden sm:block phone-landscape:hidden">
        Overplayed
      </span>
      {playlistId && <LogoPlaylistCrumb playlistId={playlistId} />}
    </Link>
  );
};

export default Logo;
