import ExternalLink from "../ui/ExternalLink";

const REPO_URL = "https://github.com/GG-Angel/overplayed";
const LINKS = [
  { label: "GitHub", href: REPO_URL },
  { label: "What's new", href: `${REPO_URL}/releases` },
  { label: "Report a bug", href: `${REPO_URL}/issues/new` },
];

const Footer = () => (
  <footer className="border-border text-muted mx-[calc(50%-50vw)] flex flex-wrap gap-x-7 border-t-2 px-[calc(50vw-50%)] py-4 text-sm">
    {LINKS.map(({ label, href }) => (
      <ExternalLink key={label} href={href} className="py-2">
        {label}
      </ExternalLink>
    ))}
  </footer>
);

export default Footer;
