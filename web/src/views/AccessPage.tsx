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
          <Skeleton className="h-16.25 w-75" />
          <Skeleton className="h-10" />
          <Skeleton className="h-5 w-52" />
        </AccessFormFields>
      </AccessLayout>
    ),
  }
);

const AccessPage = () => (
  <Page className="items-center gap-14 pt-8 pb-24 md:pt-14 lg:flex-1 lg:flex-row lg:justify-center lg:gap-24 lg:pt-0 lg:pb-14">
    <AccessRequestSection />
  </Page>
);

export default AccessPage;
