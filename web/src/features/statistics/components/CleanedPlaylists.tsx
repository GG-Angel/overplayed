import { useState } from "react";
import type { PlaylistMetricsResponse, PlaylistResponse } from "@/api/generated/model";
import Button from "@/components/ui/buttons/Button";
import { formatCount, formatPercentage } from "@/lib/utils";
import StatsSection from "./StatsSection";

const PREVIEW_COUNT = 5;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

type CleanedPlaylistsProps = {
  playlistMetrics: PlaylistMetricsResponse[];
  playlists: PlaylistResponse[];
};

const CleanedPlaylists = ({ playlistMetrics, playlists }: CleanedPlaylistsProps) => {
  const [showAll, setShowAll] = useState(false);
  const shownMetrics = showAll ? playlistMetrics : playlistMetrics.slice(0, PREVIEW_COUNT);
  const playlistNames = new Map(playlists.map(({ id, name }) => [id, name]));

  return (
    <StatsSection
      title="Playlists you've cleaned"
      subtitle="This is how much you cut from each playlist."
    >
      <div className="flex gap-4 text-xs text-muted">
        <p className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" />
          Cut
        </p>
        <p className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-faded" />
          Kept
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {shownMetrics.map(({ playlist_id, num_swipes, num_cuts, cut_rate, last_swiped_at }) => (
          <li key={playlist_id}>
            <div className="flex justify-between items-baseline gap-3 text-sm mb-1.5">
              <div className="flex flex-col xs:flex-row xs:items-baseline xs:gap-2 min-w-0">
                <p className="truncate font-medium" title={playlistNames.get(playlist_id)}>
                  {playlistNames.get(playlist_id) ?? "Unknown playlist"}
                </p>
                <p className="shrink-0 text-xs text-muted">{formatDate(last_swiped_at)}</p>
              </div>
              <p className="shrink-0">
                {formatCount(num_cuts)} of {formatCount(num_swipes)} cut
              </p>
            </div>
            <div className="flex gap-0.5 h-2.5 overflow-hidden rounded">
              <div className="bg-primary" style={{ width: formatPercentage(cut_rate) }} />
              <div className="flex-1 bg-faded" />
            </div>
          </li>
        ))}
      </ul>
      {shownMetrics.length < playlistMetrics.length && (
        <Button variant="tertiary" className="self-center" onClick={() => setShowAll(true)}>
          Show more
        </Button>
      )}
    </StatsSection>
  );
};

export default CleanedPlaylists;
