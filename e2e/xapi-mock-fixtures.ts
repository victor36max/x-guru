export const MOCK_PROFILE_DATA = {
  id: "u-901",
  username: "mock_creator",
  name: "Mock Creator",
  description: "Shipping local-first writing tools with real benchmarks.",
  pinned_tweet_id: "t-901",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 340, following_count: 140, tweet_count: 28 },
};

export const MOCK_POSTS_DATA = [
  {
    id: "t-901",
    text: "My $12 coffee experiment taught me why 70% of small-account posts stay quiet.",
    created_at: "2026-12-26T09:00:00.000Z",
    public_metrics: {
      impression_count: 540,
      like_count: 24,
      reply_count: 7,
      retweet_count: 2,
      quote_count: 1,
      bookmark_count: 8,
    },
  },
  {
    id: "t-902",
    text: "Excited to share our v2 update today! Big news coming soon.",
    created_at: "2026-12-25T14:00:00.000Z",
    public_metrics: {
      impression_count: 65,
      like_count: 3,
      reply_count: 0,
      retweet_count: 0,
      quote_count: 0,
      bookmark_count: 0,
    },
  },
];

function buildMockRepliesSearch() {
  return {
    data: [
      {
        id: "rep-e2e-1",
        author_id: "u-501",
        text: "How long did the SQLite migration take?",
        created_at: new Date(Date.now() - 8 * 60_000).toISOString(),
        public_metrics: { like_count: 4 },
      },
      {
        id: "rep-e2e-2",
        author_id: "u-502",
        text: "Nice chart, we tried this last quarter.",
        created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
        public_metrics: { like_count: 2 },
      },
    ],
  };
}

function buildMockTrainsSearch() {
  return {
    data: [
      {
        id: "train-fresh-1",
        author_id: "u-701",
        conversation_id: "train-fresh-1",
        text: "Our $12 coffee experiment beat paid ads by 4x this morning.",
        created_at: new Date(Date.now() - 25 * 60_000).toISOString(),
        public_metrics: {
          impression_count: 4200,
          like_count: 112,
          reply_count: 18,
          retweet_count: 5,
          quote_count: 4,
          bookmark_count: 9,
        },
      },
      {
        id: "station-old-2",
        author_id: "u-702",
        conversation_id: "station-old-2",
        text: "Old viral station post from 9 hours ago that should be rejected.",
        created_at: new Date(Date.now() - 540 * 60_000).toISOString(),
        public_metrics: {
          impression_count: 90_000,
          like_count: 1800,
          reply_count: 340,
          retweet_count: 220,
          quote_count: 45,
          bookmark_count: 500,
        },
      },
    ],
  };
}

export function buildMockSearchRecentResponse(reqUrl: string) {
  const query = new URL(reqUrl, "http://127.0.0.1").searchParams.get("query") ?? "";
  return query.includes("conversation_id:") ? buildMockRepliesSearch() : buildMockTrainsSearch();
}
