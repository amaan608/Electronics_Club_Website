import Image from "next/image";

// Sponsor credit for Embedded 101, shown on the landing page.
// To change or remove the sponsor, edit this file (and drop <Sponsor /> from the home page).
const sponsor = {
  name: "EWskills",
  event: "Embedded 101",
  href: "https://www.ewskills.com/",
  // White and cyan version of the logo, made for dark backgrounds.
  logo: "/art/ewskills-logo.png",
  width: 600,
  height: 120,
};

export function Sponsor() {
  return (
    <a className="sponsor" href={sponsor.href} target="_blank" rel="sponsored noopener noreferrer">
      <span className="sponsor-label">{sponsor.event} · Powered by</span>
      <Image className="sponsor-logo" src={sponsor.logo} alt={sponsor.name} width={sponsor.width} height={sponsor.height} priority />
    </a>
  );
}
