import { motion } from "framer-motion";
import { Key, Scissors, Undo } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { TrackResponse } from "@/api/generated/model";
import { useListPlaylists } from "@/api/generated/playlists";
import { useGetGlobalSwipeStats } from "@/api/generated/stats";
import { useGetCurrentUser, useGetSwipeLeaderboard } from "@/api/generated/users";
import carouselTracks from "@/assets/carousel-tracks.json";
import Page from "@/components/layout/Page";
import Button from "@/components/ui/buttons/Button";
import Card from "@/components/ui/cards/Card";
import CounterCard, { CounterCardSkeleton } from "@/components/ui/cards/CounterCard";
import Divider from "@/components/ui/Divider";
import Image from "@/components/ui/Image";
import Skeleton from "@/components/ui/Skeleton";
import { Spinner } from "@/components/ui/Spinner";
import SpotifyIcon from "@/components/ui/SpotifyIcon";
import { useAuthContext } from "@/features/session/auth/AuthContext";
import useAuth from "@/features/session/auth/useAuth";
import SwipeButtons from "@/features/swipe/components/SwipeButtons";
import SwipeCardStack from "@/features/swipe/components/SwipeCardStack";
import useAutoSwipe from "@/features/swipe/hooks/useAutoSwipe";
import { LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { cn, fallbackImageUrl, formatCount, formatPercentage, shuffleArray } from "@/lib/utils";

const CAROUSEL_TRACKS: TrackResponse[] = carouselTracks;
const LEADERBOARD_ROWS = 5;
const LEADERBOARD_SKELETON_KEYS = Array.from(
  { length: LEADERBOARD_ROWS },
  (_, row) => `leaderboard-skeleton-${row}`
);
const STEPS = [
  {
    heading: "Pick a playlist",
    body: "Connect Spotify and choose any playlist — even the 2,000-song dumpster fire.",
  },
  {
    heading: "Swipe through it",
    body: "A 30-second preview plays for each track. Swipe right to keep, left to cut.",
  },
  {
    heading: "Confirm the purge",
    body: "Review the cuts, back them up if you want, and delete all in just one click.",
  },
];

const CallToAction = () => {
  const navigate = useNavigate();
  const { user, isLoading, login } = useAuth();
  const { hasRequestedAccess } = useAuthContext();

  return (
    <div className="flex flex-col-reverse items-center justify-center xs:flex-row gap-3 w-full max-w-xl self-center">
      {isLoading && <Spinner className="flex items-center h-10" size="sm" />}

      {!isLoading &&
        (user ? (
          <Button
            key="view-playlists-btn"
            className="self-center"
            size="lg"
            icon={SpotifyIcon}
            onClick={() => navigate("/playlists")}
          >
            View your playlists
          </Button>
        ) : (
          <>
            <Button
              key="request-access-btn"
              icon={Key}
              className={cn(
                "overflow-visible group relative flex items-center",
                hasRequestedAccess ? "w-full" : "self-center"
              )}
              size="lg"
              variant={hasRequestedAccess ? "secondary" : "primary"}
              onClick={() => navigate("/access")}
            >
              Request Access
              <motion.div
                initial={{ opacity: 0, scale: 0.75, rotate: 4 }}
                animate={{ opacity: 1, scale: 1, rotate: 3 }}
                transition={{ delay: 0.6, duration: 0.25 }}
                hidden={hasRequestedAccess}
                className="absolute text-xs sm:text-sm pointer-events-none origin-bottom-left -top-3/5 left-full text-primary/75 hidden xs:flex items-center gap-2"
              >
                <Undo className="-rotate-24" />
                New? Start here!
              </motion.div>
            </Button>
            <Button
              key="log-in"
              hidden={!hasRequestedAccess}
              icon={SpotifyIcon}
              className="w-full"
              size="lg"
              variant="primary"
              onClick={login}
            >
              Log in with Spotify
            </Button>
          </>
        ))}
    </div>
  );
};

const Leaderboard = () => {
  const { data: leaderboard } = useGetSwipeLeaderboard();

  if (!leaderboard) {
    return (
      <div className="flex flex-col gap-1.5 mt-4">
        {LEADERBOARD_SKELETON_KEYS.map((key) => (
          <Skeleton key={key} tone="muted" radius="sm" className="h-11 w-full" />
        ))}
      </div>
    );
  }

  if (leaderboard.length === 0) {
    return (
      <Card
        tone="muted"
        padding="lg"
        className="flex flex-col items-center gap-1 text-sm text-center mt-3"
      >
        <Scissors className="size-6 text-muted" />
        <p className="font-medium">The board's wide open</p>
        <p className="text-xs text-muted">Start swiping to claim the top spot.</p>
      </Card>
    );
  }

  return (
    <table className="leaderboard">
      <thead>
        <tr>
          <th className="text-left">Rank</th>
          <th className="text-left">User</th>
          <th className="text-center">Swipes</th>
          <th className="hidden xs:table-cell text-center">Cuts</th>
          <th className="hidden sm:table-cell text-center">Rate</th>
        </tr>
      </thead>
      <tbody>
        {leaderboard.slice(0, LEADERBOARD_ROWS).map(({ user, metrics }, index) => (
          <tr key={user.id}>
            <td className={cn(index === 0 && "text-accent")}>#{index + 1}</td>
            <td className="max-w-0 w-full">
              <div className="flex items-center gap-2.5">
                <Image
                  src={fallbackImageUrl(user.picture_url)}
                  className="size-8 aspect-square object-cover rounded-full"
                  alt={user.display_name ?? "Unknown user"}
                />
                <span className="font-medium truncate min-w-0">
                  {user.display_name ?? "Unknown"}
                </span>
              </div>
            </td>
            <td className="cap-xs text-center">{formatCount(metrics.total_swipes)}</td>
            <td className="cap-sm hidden xs:table-cell text-center">
              {formatCount(metrics.total_cuts)}
            </td>
            <td className="hidden sm:table-cell text-center">
              {formatPercentage(metrics.cut_rate)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const LandingPage = () => {
  const carousel = useAutoSwipe(useMemo(() => shuffleArray(CAROUSEL_TRACKS), []));
  const { data: metrics } = useGetGlobalSwipeStats();
  const { isSuccess: isLoggedIn } = useGetCurrentUser();
  const { data: playlists } = useListPlaylists({ query: { enabled: isLoggedIn } });

  const metricsDisplayed = [
    { label: "Songs swiped", amount: metrics && formatCount(metrics.total_swipes) },
    { label: "Cut rate", amount: metrics && formatPercentage(metrics.cut_rate) },
    { label: "Songs cut", amount: metrics && formatCount(metrics.total_cuts) },
  ];

  const largestPlaylist = playlists
    ?.filter((p) => p.id !== LIKED_SONGS_PLAYLIST_ID)
    ?.reduce<(typeof playlists)[number] | undefined>((prev, curr) => {
      if (!prev) return curr;
      return curr.tracks.total > prev.tracks.total ? curr : prev;
    }, undefined);

  return (
    <Page width="3xl" gap="lg" className="py-8">
      <h1 className="text-center">
        <span className="block">Your playlist is bloated.</span>{" "}
        <span className="block text-muted">
          <span className="text-primary">Swipe</span> the dead weight away.
        </span>
      </h1>
      <h3 className="text-center self-center max-w-100 sm:max-w-md">
        Tinder for your playlists. Swipe right to keep, left to cut. Clean up years of saved songs
        in minutes.
      </h3>
      <CallToAction />

      <Card
        className="flex flex-col items-center gap-6 pointer-events-none"
        tone="muted"
        radius="lg"
        padding="lg"
      >
        <SwipeCardStack
          topCardRef={carousel.currentCardRef}
          tracks={carousel.displayedTracks}
          onSwipeEnd={carousel.moveToNextTrack}
        />
        <SwipeButtons />
      </Card>

      <div className="flex flex-col gap-3">
        <h3 className="text-center">Three steps toward a cleaner playlist</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STEPS.map((step, index) => (
            <Card key={step.heading} className="flex flex-col gap-1.5 py-3">
              <div className="flex items-center justify-center size-6 bg-card-foreground text-card rounded-full text-sm font-semibold select-none">
                {index + 1}
              </div>
              <div>
                <p className="font-medium text-sm">{step.heading}</p>
                <p className="text-sm text-muted">{step.body}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-center">By the numbers</h3>
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-3">
          {metricsDisplayed.map((metric) =>
            metric.amount ? (
              <CounterCard
                key={metric.label}
                label={metric.label}
                amount={metric.amount}
                tone="muted"
                className="first:col-span-1 xs:first:col-span-2 sm:first:col-span-1"
              />
            ) : (
              <CounterCardSkeleton key={metric.label} tone="muted" />
            )
          )}
        </div>
      </div>

      <div className="flex flex-col overflow-auto">
        <h3 className="text-center">Top users</h3>
        <p className="text-xs text-center text-muted">Based on tracks cut, last 30 days</p>
        <Leaderboard />
      </div>

      {largestPlaylist && metrics && (
        <>
          <Divider />
          <p className="text-muted text-center wrap-break-word">
            Your playlist{" "}
            <Link to={`/playlists/${largestPlaylist.id}/swipe`} className="text-accent underline">
              {largestPlaylist.name}
            </Link>{" "}
            has {formatCount(largestPlaylist.tracks.total)} tracks. You could cut about{" "}
            {formatCount(Math.round(largestPlaylist.tracks.total * metrics.cut_rate))}.
          </p>
        </>
      )}
    </Page>
  );
};

export default LandingPage;
