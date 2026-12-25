import { buildPublicPageMetadata } from "@/lib/metadata";
import LandingPage from "@/views/LandingPage";

export const metadata = buildPublicPageMetadata("/");

const Page = () => <LandingPage />;

export default Page;
