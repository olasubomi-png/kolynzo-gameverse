import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { getCommunityBySlug } from "@/lib/communities";
import {
  ensureDefaultChannels,
  getChannelBySlug,
  isStaff,
  listChannels,
  listMessages,
  requireChatAccess,
} from "@/lib/community-chat";
import { CommunityChat } from "@/components/CommunityChat";
import { CommunityError } from "@/lib/communities";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ channel?: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  return { title: community ? `${community.name} chat` : "Chat" };
}

export default async function CommunityChatPage({
  params,
  searchParams,
}: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();

  const { data: session } = await auth.getSession();
  if (!session?.user?.id) {
    redirect("/auth/sign-in");
  }

  await ensureGamerProfile({
    authUserId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });
  const me = await getProfileByAuthUserId(session.user.id);
  if (!me) {
    return (
      <div className="py-16 text-center text-sm text-[#8a8a8a]">
        Profile unavailable.
      </div>
    );
  }

  const access = await requireChatAccess(community, me.id);
  if (!access) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-16 text-center">
        <h1 className="text-xl font-bold text-white">Members only</h1>
        <p className="text-sm text-[#8a8a8a]">
          Join {community.name} to open channels and group chat.
          {community.visibility === "private"
            ? " Private communities require approval."
            : ""}
        </p>
        <Link
          href={`/communities/${community.slug}`}
          className="inline-flex rounded-full bg-[#FF3038] px-4 py-2 text-sm font-semibold text-white"
        >
          Back to community
        </Link>
      </div>
    );
  }

  let channels: Awaited<ReturnType<typeof listChannels>> = [];
  let channelError: string | null = null;
  try {
    await ensureDefaultChannels(community.id, me.id);
    channels = await listChannels(community.id);
  } catch (err) {
    channelError =
      err instanceof CommunityError
        ? err.message
        : "Could not load channels. Apply migration 008 if missing.";
  }

  if (channelError) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-8 text-center text-sm text-red-200">
        {channelError}
      </div>
    );
  }

  if (channels.length === 0) {
    return (
      <div className="py-16 text-center text-sm text-[#8a8a8a]">
        No channels available.
      </div>
    );
  }

  const requested = sp.channel?.toLowerCase();
  const active =
    channels.find((c) => c.slug === requested) ||
    channels.find((c) => c.slug === "general") ||
    channels[0];

  const messages = await listMessages({ channelId: active.id, limit: 40 });

  return (
    <div className="-mx-3 -mt-2 sm:-mx-4">
      <CommunityChat
        communitySlug={community.slug}
        communityName={community.name}
        initialChannels={channels}
        initialChannelSlug={active.slug}
        initialMessages={messages}
        viewerGamerId={me.id}
        isStaff={isStaff(access.role)}
        canPost={true}
      />
    </div>
  );
}
