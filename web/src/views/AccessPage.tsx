"use client";

import dynamic from "next/dynamic";
import Page from "@/components/layout/Page";
import Skeleton from "@/components/ui/Skeleton";
import AccessIntro from "@/features/session/components/AccessIntro";
import QueueOverview from "@/features/session/components/QueueOverview";

const AccessRequestSection = dynamic(
  () => import("@/features/session/components/AccessRequestSection"),
  {
    ssr: false,
    loading: () => (
      <>
        <section className="flex flex-col gap-6 w-full max-w-lg">
          <AccessIntro overview={undefined} access={undefined} />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-20" />
            <Skeleton radius="xs" className="w-75 h-16.25" />
            <Skeleton radius="xs" className="h-10" />
            <Skeleton radius="xs" className="w-52 h-5" />
          </div>
        </section>
        <QueueOverview overview={undefined} access={undefined} />
      </>
    ),
  }
);

const AccessPage = () => (
  <Page className="lg:flex-1 lg:flex-row lg:justify-center items-center gap-14 lg:gap-24 pt-8 md:pt-14 lg:pt-0 pb-24 lg:pb-14">
    <AccessRequestSection />
  </Page>
);

export default AccessPage;
