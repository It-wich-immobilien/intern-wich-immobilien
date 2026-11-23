// The Wich Immobilien logo (files in web/public/brand/, from the official logo SVG).
//  full   – house symbol + "WICH IMMOBILIEN" (side menu, sign-in pages)
//  symbol – only the house (phone top bar)
// "Intern" is written underneath in brand blue, in the same style as "IMMOBILIEN".
// Dark mode uses a lighter version (the logo grey is hard to read on dark backgrounds).
/* eslint-disable @next/next/no-img-element */
export function BrandLogo({ variant = "full", intern = true, className = "" }: { variant?: "full" | "symbol"; intern?: boolean; className?: string }) {
  const file = variant === "full" ? "wich-logo" : "wich-symbol";
  const size = variant === "full" ? "h-7 w-auto md:h-8" : "h-7 w-auto"; // a bit smaller on the phone
  return (
    <span className={`inline-flex flex-col ${variant === "full" ? "items-end" : "flex-row items-center gap-2"} ${className}`}>
      <img src={`/brand/${file}.svg`} alt="Wich Immobilien" className={`${size} dark:hidden`} />
      <img src={`/brand/${file}-dark.svg`} alt="Wich Immobilien" className={`${size} hidden dark:block`} />
      {intern && (
        <span className={`whitespace-nowrap font-medium uppercase leading-none text-brand ${variant === "full" ? "mt-1.5 text-[10px] tracking-[0.3em]" : "text-[11px] tracking-[0.2em]"}`}>Intern</span>
      )}
    </span>
  );
}
