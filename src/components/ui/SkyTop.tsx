/** the sky over the top of a page (see .sky-top). The site shell draws the short one; a page that cuts clips puts `<SkyTop tall />` first */
export function SkyTop({ tall }: { tall?: boolean }) {
  return <div aria-hidden className="sky-top" data-tall={tall ? "" : undefined} />;
}
