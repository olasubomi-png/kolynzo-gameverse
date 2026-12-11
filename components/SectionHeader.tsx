import Link from "next/link";

type Props = {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
};

export function SectionHeader({
  title,
  subtitle,
  href,
  linkLabel = "View all",
}: Props) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-sm text-[#8a8a8a]">{subtitle}</p>
        ) : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="shrink-0 text-sm font-medium text-[#FF3038] hover:text-white"
        >
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
