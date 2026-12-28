"use client";

import { Info, Key } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useGetQueueOverview } from "@/api/generated/queue";
import Page from "@/components/layout/Page";
import Divider from "@/components/ui/Divider";
import { EmailCollectionModal } from "@/features/session/components/AccessNotices";
import QueueOverview from "@/features/session/components/QueueOverview";

const AccessRequestSection = dynamic(
  () => import("@/features/session/components/AccessRequestSection"),
  { ssr: false, loading: () => <div className="h-57 sm:h-44" /> }
);

const AccessPage = () => {
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const { data: queueOverview } = useGetQueueOverview();

  return (
    <Page width="xl" className="pt-2 pb-8">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1>Request Access</h1>
          <Key className="text-accent shrink-0 size-6 sm:size-8 md:size-10" />
        </div>
        <p>
          Spotify limits how many users this app can serve at once, so access is granted in turns,
          24 hours at a time.
        </p>
        <p>Join the waitlist and we'll let you in as soon as a spot frees up!</p>
        <button
          type="button"
          onClick={() => setIsEmailModalOpen(true)}
          className="text-muted text-sm w-fit text-left flex items-center gap-1.5 cursor-pointer hover:underline"
        >
          <Info className="size-3.5" /> Why do you need my email?
        </button>
      </div>

      <Divider />

      <div className="flex flex-col items-center gap-6">
        <h2>Availability</h2>
        <QueueOverview overview={queueOverview} access={undefined} />
      </div>

      <Divider />

      <AccessRequestSection />

      {isEmailModalOpen && <EmailCollectionModal onClose={() => setIsEmailModalOpen(false)} />}
    </Page>
  );
};

export default AccessPage;
