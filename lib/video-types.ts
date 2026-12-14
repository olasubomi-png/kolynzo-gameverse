export type FeedVideo = {
  id: string;
  videoUrl: string;
  caption: string;
  gameTitle: string;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};
