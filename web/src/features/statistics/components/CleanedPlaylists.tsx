import { useState } from "react";
import type { PlaylistMetricsResponse, PlaylistResponse } from "@/api/generated/model";
import Button from "@/components/ui/buttons/Button";
import { formatCount, formatPercentage } from "@/lib/utils";
import StatsSection from "./StatsSection";

const PREVIEW_COUNT = 5;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

interface CleanedPlaylistsProps {
  playlistMetrics: PlaylistMetricsResponse[];
  playlists: PlaylistResponse[];
}

const CleanedPlaylists = ({ playlistMetrics, playlists }: CleanedPlaylistsProps) => {
  const [showAll, setShowAll] = useState(false);
  const shownMetrics = showAll ? playlistMetrics : playlistMetrics.slice(0, PREVIEW_COUNT);
  const playlistNames = new Map(playlists.map(({ id, name }) => [id, name]));

  return (
    <StatsSection
      title="Playlists you've cleaned"
      subtitle="This is how much you cut from each playlist."
    >
      <div className="text-muted flex gap-4 text-xs">
        <p className="flex items-center gap-1.5">
          <span className="bg-primary size-2.5 rounded-sm" />
          Cut
        </p>
        <p className="flex items-center gap-1.5">
          <span className="bg-faded size-2.5 rounded-sm" />
          Kept
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {shownMetrics.map(({ playlist_id, num_swipes, num_cuts, cut_rate, last_swiped_at }) => (
          <li key={playlist_id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <div className="xs:flex-row xs:items-baseline xs:gap-2 flex min-w-0 flex-col">
                <p className="truncate font-medium" title={playlistNames.get(playlist_id)}>
                  {playlistNames.get(playlist_id) ?? "Unknown playlist"}
                </p>
                <p className="text-muted shrink-0 text-xs">{formatDate(last_swiped_at)}</p>
              </div>
              <p className="shrink-0">
                {formatCount(num_cuts)} of {formatCount(num_swipes)} cut
              </p>
            </div>
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded">
              <svg
                aria-hidden="true"
                width={formatPercentage(cut_rate)}
                className="bg-primary h-full"
              />
              <div className="bg-faded flex-1" />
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
