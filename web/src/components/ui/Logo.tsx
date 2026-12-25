import { SkipForward } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useGetPlaylist } from "@/api/generated/playlists";
import { extractPlaylistCoverUrl } from "@/components/playlist/cover";
import { useUnsavedCuts } from "@/features/swipe/provider/UnsavedCutsContext";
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
  const { playlistId } = useParams();
  const navigate = useNavigate();
  const { leave } = useUnsavedCuts();

  return (
    <Link
      to="/"
      onClick={(event) => {
        event.preventDefault();
        leave(() => navigate("/"));
      }}
      aria-label="Overplayed - Navigate Home"
      className="inline-flex items-center gap-1.5 h-9 select-none overflow-hidden"
    >
      <SkipForward className="text-primary shrink-0" />
      <span className="text-lg font-semibold hidden sm:block">Overplayed</span>
      {playlistId && <LogoPlaylistCrumb playlistId={playlistId} />}
    </Link>
  );
};

export default Logo;
