import type { Metadata } from "next";
import { buildPublicPageMetadata } from "@/lib/metadata";
import AccessPage from "@/views/AccessPage";

export const metadata: Metadata = {
  title: "Request Access",
  ...buildPublicPageMetadata("/access"),
};

const Page = () => <AccessPage />;

export default Page;
