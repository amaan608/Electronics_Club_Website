import { ScrambleText } from "./motion";
import Link from "next/link";
export function PageHeading({
  title,
  description,
  section,
  crumb = true,
}: {
  title: string;
  description: string;
  section: string;
  // Hide the "Home / Section" trail above the title.
  crumb?: boolean;
}) {
  return (
    <div className="page-heading">
      {crumb && <div className="crumb">
        <Link href="/">Home</Link>
        <span>/</span>
        {section}
      </div>}
      <h1 className="display"><ScrambleText text={title} /></h1>
      <p>{description}</p>
    </div>
  );
}
