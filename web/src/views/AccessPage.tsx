"use client";

import dynamic from "next/dynamic";
import Page from "@/components/layout/Page";
import AccessIntro from "@/features/session/components/AccessIntro";

const AccessRequestSection = dynamic(
  () => import("@/features/session/components/AccessRequestSection"),
  {
    ssr: false,
    loading: () => (
      <section className="flex flex-col gap-6 w-full max-w-lg">
        <AccessIntro overview={undefined} access={undefined} />
      </section>
    ),
  }
);

const AccessPage = () => (
  <Page className="lg:flex-row lg:justify-center items-center gap-14 lg:gap-24 pt-8 md:pt-14 pb-24">
    <AccessRequestSection />
  </Page>
);

export default AccessPage;
