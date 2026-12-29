import { ExternalLink, Home } from "lucide-react";
import type { PlaylistResponse, TrackResponse } from "@/api/generated/model";
import MessageState from "@/components/states/MessageState";
import useConfetti from "@/hooks/useConfetti";
import { KAOMOJIS } from "@/lib/constants";
import { formatPercentage, openExternalUrl } from "@/lib/utils";
import DiscardPile from "./DiscardPile";

interface TracksRemovedProps {
  tracks: TrackResponse[];
  playlistTotal: number;
  backupPlaylist: PlaylistResponse | null;
  onReturnHome: () => void;
}

const TracksRemoved = ({
  tracks,
  playlistTotal,
  backupPlaylist,
  onReturnHome,
}: TracksRemovedProps) => {
  const removedPercentage = playlistTotal > 0 ? tracks.length / playlistTotal : 0;

  useConfetti({ enabled: true });

  return (
    <>
      <DiscardPile tracks={tracks} />
      <MessageState
        kaomoji={KAOMOJIS.proud}
        title="Tracks Removed!"
        tone="positive"
        subtitle={
          <>
            <p>
              You just cleaned out{" "}
              <span className="text-primary">{formatPercentage(removedPercentage)}</span> of your
              playlist.
            </p>
            <p className="text-muted text-sm">(now you get to skip less)</p>
          </>
        }
        actions={[
          backupPlaylist && {
            label: "Open Backup Playlist",
            icon: ExternalLink,
            variant: "secondary",
            onClick: () => openExternalUrl(backupPlaylist.external_urls.spotify),
          },
          { label: "Return Home", icon: Home, variant: "primary", onClick: onReturnHome },
        ]}
      />
    </>
  );
};

export default TracksRemoved;
