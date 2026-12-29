import type { ReactNode } from "react";
import Page from "@/components/layout/Page";

interface SwipePageLayoutProps {
  progress: ReactNode;
  card: ReactNode;
  buttons: ReactNode;
  actions: ReactNode;
  player: ReactNode;
}

const SwipePageLayout = ({ progress, card, buttons, actions, player }: SwipePageLayoutProps) => (
  <Page className="phone-landscape:grid phone-landscape:grid-cols-[auto_1fr_auto] phone-landscape:grid-rows-[1fr_auto] phone-landscape:gap-2 phone-landscape:py-2 h-full w-screen items-center gap-3 overflow-x-hidden overflow-y-auto px-4 py-2 sm:gap-4 sm:py-6">
    <div className="phone-landscape:fixed phone-landscape:top-3 phone-landscape:inset-x-0 phone-landscape:mx-auto phone-landscape:max-w-60 w-full max-w-3xl">
      {progress}
    </div>
    <div className="phone-landscape:contents flex w-full flex-1 shrink-0 flex-col items-center justify-center gap-4 sm:gap-6">
      <div className="@container-size phone-landscape:col-start-2 phone-landscape:row-span-2 phone-landscape:row-start-1 phone-landscape:h-full phone-landscape:min-h-0 phone-landscape:max-h-none flex max-h-78 min-h-56 w-full flex-1 items-center justify-center sm:max-h-86 lg:max-h-98">
        {card}
      </div>
      <div className="phone-landscape:contents flex flex-col items-center gap-3">
        {buttons}
        <div className="phone-landscape:col-start-1 phone-landscape:row-start-1 phone-landscape:self-end relative flex items-center justify-center gap-2">
          {actions}
        </div>
      </div>
    </div>
    <div className="phone-landscape:col-start-3 phone-landscape:row-start-1 phone-landscape:self-end w-full max-w-3xl">
      {player}
    </div>
  </Page>
);

export default SwipePageLayout;
