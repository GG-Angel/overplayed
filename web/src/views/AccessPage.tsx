"use client";

import dynamic from "next/dynamic";
import Page from "@/components/layout/Page";
import Skeleton from "@/components/ui/Skeleton";
import AccessFormFields from "@/features/session/components/AccessFormFields";
import AccessIntro from "@/features/session/components/AccessIntro";
import AccessLayout from "@/features/session/components/AccessLayout";

const AccessRequestSection = dynamic(
  () => import("@/features/session/components/AccessRequestSection"),
  {
    ssr: false,
    loading: () => (
      <AccessLayout overview={undefined} access={undefined}>
        <AccessIntro overview={undefined} access={undefined} />
        <AccessFormFields>
          <Skeleton className="h-24" />
          <Skeleton className="w-75 h-16.25" />
          <Skeleton className="h-10" />
          <Skeleton className="w-52 h-5" />
        </AccessFormFields>
      </AccessLayout>
    ),
  }
);

const AccessPage = () => (
  <Page className="lg:flex-1 lg:flex-row lg:justify-center items-center gap-14 lg:gap-24 pt-8 md:pt-14 lg:pt-0 pb-24 lg:pb-14">
    <AccessRequestSection />
  </Page>
);

export default AccessPage;
