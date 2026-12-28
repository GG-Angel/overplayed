"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useListPlaylists } from "@/api/generated/playlists";
import { useGetGlobalSwipeStats, useGetUserSwipeStats } from "@/api/generated/stats";
import Page from "@/components/layout/Page";
import ErrorState from "@/components/states/ErrorState";
import MessageState from "@/components/states/MessageState";
import Skeleton from "@/components/ui/Skeleton";
import CleanedPlaylists from "@/features/statistics/components/CleanedPlaylists";
import CutArtists from "@/features/statistics/components/CutArtists";
import DecadeChart from "@/features/statistics/components/DecadeChart";
import Graveyard from "@/features/statistics/components/Graveyard";
import SwipeCounts from "@/features/statistics/components/SwipeCounts";
import VerdictCard from "@/features/statistics/components/VerdictCard";
import { KAOMOJIS } from "@/lib/constants";

const StatsSkeleton = () => (
  <Page width="4xl" gap="sm" className="pt-2 pb-8">
    <h1 className="text-center">Your Statistics</h1>
    <Skeleton className="h-48 md:h-34" />
    <Skeleton className="h-72 xs:h-53 md:h-26" />
    <div className="flex flex-col md:flex-row gap-4">
      <Skeleton className="md:flex-1 h-67" />
      <Skeleton className="md:flex-1 h-67" />
    </div>
    <Skeleton className="h-83" />
  </Page>
);

const StatsPage = () => {
  const router = useRouter();
  const userStats = useGetUserSwipeStats();
  const globalStats = useGetGlobalSwipeStats();
  const { data: playlists, isLoading: isLoadingPlaylists } = useListPlaylists();

  if (userStats.isLoading || globalStats.isLoading || isLoadingPlaylists) {
    return <StatsSkeleton />;
  }
  if (!userStats.isSuccess || !globalStats.isSuccess) {
    return <ErrorState message="Failed to Load Stats" />;
  }

  const metrics = userStats.data;

  if (metrics.num_swipes === 0) {
    return (
      <>
        <h1 className="text-center py-2">Your Statistics</h1>
        <MessageState
          kaomoji={KAOMOJIS.uncertain}
          title="Nothing to show yet"
          subtitle={<p className="text-muted">Swipe a playlist to see your statistics.</p>}
          actions={[
            { label: "Choose a Playlist", icon: Play, onClick: () => router.push("/playlists") },
          ]}
        />
      </>
    );
  }

  return (
    <Page width="4xl" gap="sm" className="pt-2 pb-8">
      <h1 className="text-center">Your Statistics</h1>
      <VerdictCard userCutRate={metrics.cut_rate} globalCutRate={globalStats.data.cut_rate} />
      <SwipeCounts metrics={metrics} />
      <div className="flex flex-col md:flex-row gap-4 empty:hidden">
        {metrics.top_cut_artists.length > 0 && <CutArtists artists={metrics.top_cut_artists} />}
        {metrics.decades.some(({ num_cuts }) => num_cuts > 0) && (
          <DecadeChart decades={metrics.decades} />
        )}
      </div>
      {metrics.recent_cuts.length > 0 && <Graveyard cuts={metrics.recent_cuts} />}
      <CleanedPlaylists playlistMetrics={metrics.playlists} playlists={playlists ?? []} />
    </Page>
  );
};

export default StatsPage;
