"use client";

import dynamic from "next/dynamic";
import { useGetGlobalSwipeStats } from "@/api/generated/stats";
import Footer from "@/components/layout/Footer";
import Page from "@/components/layout/Page";
import CountUp from "@/components/ui/CountUp";
import Skeleton from "@/components/ui/Skeleton";
import CallToAction from "@/features/landing/components/CallToAction";
import Leaderboard from "@/features/landing/components/Leaderboard";
import SwipeDemoSkeleton from "@/features/landing/components/SwipeDemoSkeleton";
import { formatPercentage } from "@/lib/utils";

const SwipeDemo = dynamic(() => import("@/features/landing/components/SwipeDemo"), {
  ssr: false,
  loading: SwipeDemoSkeleton,
});

const GlobalStats = () => {
  const { data: metrics, isLoadingError } = useGetGlobalSwipeStats();

  if (isLoadingError) {
    return <p className="text-muted">Couldn't load the stats.</p>;
  }
  if (!metrics) {
    return <Skeleton className="h-18 sm:h-20 xl:h-24" />;
  }

  return (
    <p className="text-3xl font-semibold tracking-tighter sm:text-4xl xl:text-5xl">
      <CountUp
        value={metrics.total_swipes}
        format={(count) => Math.round(count).toLocaleString()}
      />{" "}
      songs swiped.
      <span className="text-muted block">
        <CountUp value={metrics.cut_rate} format={formatPercentage} /> didn't make the cut.
      </span>
    </p>
  );
};

const LandingPage = () => (
  <>
    <Page className="gap-24 pt-8 pb-24 sm:gap-28 sm:pb-32 md:pt-14">
      <section className="grid items-center justify-items-center gap-x-12 gap-y-12 md:grid-cols-[1fr_auto]">
        <div className="flex w-full max-w-2xl flex-col items-center gap-6 text-center text-balance md:items-start md:justify-self-start md:text-left">
          <h1 className="xs:text-5xl text-4xl xl:text-7xl">
            Your playlist is bloated.{" "}
            <span className="text-muted">
              <span className="text-primary">Swipe</span> the dead weight away.
            </span>
          </h1>
          <CallToAction />
        </div>
        <SwipeDemo />
      </section>

      <section className="grid grid-cols-1 gap-x-12 gap-y-16 md:grid-cols-[3fr_2fr]">
        <GlobalStats />
        <Leaderboard />
      </section>
    </Page>
    <Footer />
  </>
);

export default LandingPage;
