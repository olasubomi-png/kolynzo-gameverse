import Image from "next/image";
import Link from "next/link";

type Props = {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  href?: string;
  className?: string;
};

const SIZES = {
  sm: { box: 36, img: 32 },
  md: { box: 48, img: 44 },
  lg: { box: 72, img: 68 },
};

/**
 * Official KOLYNZO GAMEVERSE logo — original asset, not redesigned.
 */
export function BrandLogo({
  size = "md",
  showWordmark = false,
  href = "/",
  className = "",
}: Props) {
  const s = SIZES[size];
  const content = (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span
        className="relative shrink-0 overflow-hidden rounded-full"
        style={{ width: s.box, height: s.box }}
      >
        <Image
          src="/brand/kolynzo-logo.png"
          alt="KOLYNZO GAMEVERSE"
          width={s.img}
          height={s.img}
          className="h-full w-full object-contain"
          priority
        />
      </span>
      {showWordmark ? (
        <span className="hidden min-w-0 flex-col leading-tight sm:flex">
          <span className="text-sm font-bold tracking-wide text-white">
            KOLYNZO
          </span>
          <span className="text-[10px] font-semibold tracking-[0.12em] text-[#FF3038]">
            GAMEVERSE
          </span>
        </span>
      ) : null}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center" aria-label="KOLYNZO GAMEVERSE home">
      {content}
    </Link>
  );
}
