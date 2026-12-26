import { SkipForward } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useGetPlaylist } from "@/api/generated/playlists";
import { extractPlaylistCoverUrl } from "@/components/playlist/cover";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import { cn } from "@/lib/utils";
import Image from "./Image";

const LogoPlaylistCrumb = ({ playlistId }: { playlistId: string }) => {
  const { data: playlist } = useGetPlaylist(playlistId);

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
      <span
        className={cn(
          "text-lg font-semibold hidden sm:block",
          playlistId && "phone-landscape:hidden"
        )}
      >
        Overplayed
      </span>
      {playlistId && <LogoPlaylistCrumb playlistId={playlistId} />}
    </Link>
  );
};

export default Logo;
