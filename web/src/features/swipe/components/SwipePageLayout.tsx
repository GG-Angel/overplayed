import type { ReactNode } from "react";
import Page from "@/components/layout/Page";

type SwipePageLayoutProps = {
  progress: ReactNode;
  card: ReactNode;
  buttons: ReactNode;
  actions: ReactNode;
  player: ReactNode;
};

const SwipePageLayout = ({ progress, card, buttons, actions, player }: SwipePageLayoutProps) => (
  <Page className="items-center h-full w-screen gap-3 sm:gap-4 px-4 py-2 sm:py-6 overflow-x-hidden overflow-y-auto phone-landscape:grid phone-landscape:grid-cols-[auto_1fr_auto] phone-landscape:grid-rows-[1fr_auto] phone-landscape:gap-2 phone-landscape:py-2">
    <div className="w-full max-w-3xl phone-landscape:fixed phone-landscape:top-3 phone-landscape:inset-x-0 phone-landscape:mx-auto phone-landscape:max-w-60">
      {progress}
    </div>
    <div className="flex-1 flex flex-col w-full items-center justify-center gap-4 sm:gap-6 shrink-0 phone-landscape:contents">
      <div className="flex-1 flex w-full min-h-56 max-h-78 sm:max-h-86 lg:max-h-98 items-center justify-center @container-size phone-landscape:col-start-2 phone-landscape:row-span-2 phone-landscape:row-start-1 phone-landscape:h-full phone-landscape:min-h-0 phone-landscape:max-h-none">
        {card}
      </div>
      <div className="flex flex-col items-center gap-3 phone-landscape:contents">
        {buttons}
        <div className="relative flex justify-center items-center gap-2 phone-landscape:col-start-1 phone-landscape:row-start-1 phone-landscape:self-end">
          {actions}
        </div>
      </div>
    </div>
    <div className="w-full max-w-3xl phone-landscape:col-start-3 phone-landscape:row-start-1 phone-landscape:self-end">
      {player}
    </div>
  </Page>
);

export default SwipePageLayout;
