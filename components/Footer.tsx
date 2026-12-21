import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

type Props = {
  signedIn?: boolean;
  profileUsername?: string | null;
};

export function Footer({
  signedIn = false,
  profileUsername = null,
}: Props) {
  const profileHref = profileUsername
    ? `/u/${profileUsername}`
    : "/account";

  return (
    <footer className="mt-auto border-t border-[#2a2a2a] bg-[#090909] pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-3 py-8 sm:px-4 sm:flex-row sm:items-start sm:justify-between sm:gap-10">
        <div className="max-w-sm">
          <BrandLogo size="md" showWordmark />
          <p className="mt-3 text-sm leading-relaxed text-[#c8c8c8]">
            Your home for gaming videos, communities, conversations and live
            gaming.
          </p>
          <p className="mt-2 text-xs text-[#8a8a8a]">
            Different games, One passion, One community.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-6 text-sm sm:grid-cols-3 sm:gap-10">
          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Explore
            </p>
            <ul className="space-y-2.5 text-[#c8c8c8]">
              <li>
                <Link
                  href="/feed"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Feed
                </Link>
              </li>
              <li>
                <Link
                  href="/discover"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Discover
                </Link>
              </li>
              <li>
                <Link
                  href="/live"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Live Streams
                </Link>
              </li>
              <li>
                <Link
                  href="/events"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Events
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Community
            </p>
            <ul className="space-y-2.5 text-[#c8c8c8]">
              <li>
                <Link
                  href="/communities"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Communities
                </Link>
              </li>
              <li>
                <Link
                  href="/messages"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Messages
                </Link>
              </li>
              <li>
                <Link
                  href="/notifications"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Notifications
                </Link>
              </li>
              <li>
                <Link
                  href="/marketplace"
                  className="inline-block py-0.5 hover:text-[#FF3038]"
                >
                  Marketplace
                </Link>
              </li>
            </ul>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Account
            </p>
            <ul className="space-y-2.5 text-[#c8c8c8]">
              {signedIn ? (
                <>
                  <li>
                    <Link
                      href={profileHref}
                      className="inline-block py-0.5 hover:text-[#FF3038]"
                    >
                      My Profile
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/account"
                      className="inline-block py-0.5 hover:text-[#FF3038]"
                    >
                      Account Settings
                    </Link>
                  </li>
                  {profileUsername ? (
                    <li>
                      <Link
                        href="/create"
                        className="inline-block py-0.5 hover:text-[#FF3038]"
                      >
                        Create
                      </Link>
                    </li>
                  ) : null}
                </>
              ) : (
                <>
                  <li>
                    <Link
                      href="/auth/sign-in"
                      className="inline-block py-0.5 hover:text-[#FF3038]"
                    >
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/auth/sign-up"
                      className="inline-block py-0.5 font-medium text-[#FF3038] hover:text-white"
                    >
                      Join
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-[#2a2a2a] px-3 py-4 sm:px-4">
        <p className="mx-auto max-w-6xl text-center text-[11px] text-[#6a6a6a] sm:text-left">
          © {new Date().getFullYear()} KOLYNZO GAMEVERSE
        </p>
      </div>
    </footer>
  );
}
