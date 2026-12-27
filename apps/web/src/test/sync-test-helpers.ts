export function makeSyncProfileSuccessResponse(handle: string, followersCount = 140) {
  return {
    ok: true,
    mode: "live",
    data: {
      profile: {
        id: "u-1",
        username: handle,
        name: "Builder Demo",
        description: "Building local-first tools.",
        profileImageUrl: null,
        pinnedTweetId: null,
        followersCount,
        followingCount: 90,
        tweetCount: 15,
        verified: true,
        verifiedType: "blue",
      },
      importedPosts: {
        parsedCount: 1,
        importedCount: 1,
        updatedCount: 0,
        skippedRepliesCount: 0,
        posts: [],
      },
    },
  };
}
