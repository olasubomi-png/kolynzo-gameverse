import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-[#2a2a2a] bg-[#090909] pb-24 lg:pb-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <BrandLogo size="md" showWordmark />
          <p className="mt-3 text-sm text-[#8a8a8a]">
            Different games, One passion, One community.
          </p>
          <p className="mt-2 text-xs text-[#8a8a8a]">
            Premium gaming social platform — Phase 1 foundation.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3">
          <div>
            <p className="mb-2 font-semibold text-white">Explore</p>
            <ul className="space-y-1.5 text-[#c8c8c8]">
              <li>
                <Link href="/discover" className="hover:text-[#FF3038]">
                  Discover
                </Link>
              </li>
              <li>
                <Link href="/live" className="hover:text-[#FF3038]">
                  Live Streams
                </Link>
              </li>
              <li>
                <Link href="/events" className="hover:text-[#FF3038]">
                  Events
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold text-white">Community</p>
            <ul className="space-y-1.5 text-[#c8c8c8]">
              <li>
                <Link href="/communities" className="hover:text-[#FF3038]">
                  Communities
                </Link>
              </li>
              <li>
                <Link href="/messages" className="hover:text-[#FF3038]">
                  Messages
                </Link>
              </li>
              <li>
                <Link href="/marketplace" className="hover:text-[#FF3038]">
                  Marketplace
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold text-white">Account</p>
            <ul className="space-y-1.5 text-[#c8c8c8]">
              <li>
                <Link href="/auth/sign-in" className="hover:text-[#FF3038]">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/auth/sign-up" className="hover:text-[#FF3038]">
                  Join
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-[#2a2a2a] px-4 py-3 text-center text-xs text-[#8a8a8a]">
        © {new Date().getFullYear()} KOLYNZO GAMEVERSE
      </div>
    </footer>
  );
}
