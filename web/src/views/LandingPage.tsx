"use client";

import dynamic from "next/dynamic";
import { useGetGlobalSwipeStats } from "@/api/generated/stats";
import Footer from "@/components/layout/Footer";
import Page from "@/components/layout/Page";
import CountUp from "@/components/ui/CountUp";
import Skeleton from "@/components/ui/Skeleton";
import CallToAction from "@/features/landing/components/CallToAction";
import Leaderboard from "@/features/landing/components/Leaderboard";
import { formatPercentage } from "@/lib/utils";

const SwipeDemo = dynamic(() => import("@/features/landing/components/SwipeDemo"), {
  ssr: false,
  loading: () => (
    <>
      <div className="flex flex-col items-center gap-6">
        <Skeleton className="w-64 sm:w-72 lg:w-84 h-78 sm:h-86 lg:h-98" />
        <div className="flex gap-3">
          <Skeleton className="size-17 rounded-full" />
          <Skeleton className="size-17 rounded-full" />
        </div>
      </div>
      <div className="col-span-full h-60 lg:h-76" />
    </>
  ),
});

const GlobalStats = () => {
  const { data: metrics } = useGetGlobalSwipeStats();

  if (!metrics) return <Skeleton className="h-18 sm:h-20 xl:h-24" />;

  return (
    <p className="text-3xl sm:text-4xl xl:text-5xl font-semibold tracking-tighter">
      <CountUp
        value={metrics.total_swipes}
        format={(count) => Math.round(count).toLocaleString()}
      />{" "}
      songs swiped.
      <span className="block text-muted">
        <CountUp value={metrics.cut_rate} format={formatPercentage} /> didn't make the cut.
      </span>
    </p>
  );
};

const LandingPage = () => (
  <>
    <Page className="gap-24 sm:gap-28 pt-8 md:pt-14 pb-24 sm:pb-32">
      <section className="grid md:grid-cols-[1fr_auto] items-center justify-items-center gap-x-12 gap-y-12">
        <div className="flex flex-col items-center md:items-start gap-6 w-full max-w-2xl md:justify-self-start text-center md:text-left text-balance">
          <h1 className="text-4xl xs:text-5xl xl:text-7xl">
            Your playlist is bloated.{" "}
            <span className="text-muted">
              <span className="text-primary">Swipe</span> the dead weight away.
            </span>
          </h1>
          <CallToAction />
        </div>
        <SwipeDemo />
      </section>

      <section className="grid grid-cols-1 md:grid-cols-[3fr_2fr] gap-x-12 gap-y-16">
        <GlobalStats />
        <Leaderboard />
      </section>
    </Page>
    <Footer />
  </>
);

export default LandingPage;
