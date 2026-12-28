import ExternalLink from "../ui/ExternalLink";

const REPO_URL = "https://github.com/GG-Angel/overplayed";
const LINKS = [
  { label: "GitHub", href: REPO_URL },
  { label: "What's new", href: `${REPO_URL}/releases` },
  { label: "Report a bug", href: `${REPO_URL}/issues/new` },
];

const Footer = () => (
  <footer className="flex flex-wrap gap-x-7 mx-[calc(50%-50vw)] px-[calc(50vw-50%)] py-4 border-t-2 border-border text-sm text-muted">
    {LINKS.map(({ label, href }) => (
      <ExternalLink key={label} href={href} className="py-2">
        {label}
      </ExternalLink>
    ))}
  </footer>
);

export default Footer;
