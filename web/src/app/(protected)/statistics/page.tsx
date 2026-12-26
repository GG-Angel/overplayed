import type { Metadata } from "next";
import StatsPage from "@/views/StatsPage";

export const metadata: Metadata = { title: "Statistics" };

const Page = () => <StatsPage />;

export default Page;
