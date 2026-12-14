import Link from "next/link";

export const metadata = { title: "Create" };

export default function CreatePage() {
  return (
    <div className="mx-auto max-w-md space-y-4 pb-24 pt-8 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FF3038]/15 text-[#FF3038]">
        <span className="text-3xl font-bold">+</span>
      </div>
      <h1 className="text-2xl font-bold text-white">Create</h1>
      <p className="text-sm text-[#8a8a8a]">
        Clip uploads and livestream tools are coming in a later phase. Your
        profile, follows, and account are live now.
      </p>
      <p className="text-xs text-[#8a8a8a]">
        Different games, One passion, One community.
      </p>
      <Link
        href="/account"
        className="inline-flex rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-semibold text-white"
      >
        Go to profile settings
      </Link>
    </div>
  );
}
