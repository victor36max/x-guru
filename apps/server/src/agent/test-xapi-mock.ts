import { vi } from "vitest";

const MOCK_X_PROFILE = {
  id: "u-501",
  username: "demo_creator",
  name: "Demo Creator",
  description: "Building local-first apps in public.",
  pinned_tweet_id: "p-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 1450, following_count: 210, tweet_count: 88 },
};

const MOCK_X_POSTS = [
  {
    id: "p-1",
    text: "You can ship SQLite WAL on a $5 VPS and handle 10K requests/min.",
    created_at: "2026-12-26T11:30:00.000Z",
    public_metrics: {
      impression_count: 1200,
      like_count: 42,
      reply_count: 9,
      retweet_count: 5,
      quote_count: 3,
      bookmark_count: 25,
    },
  },
];

const MOCK_X_TRAINS = [
  {
    id: "mt-1",
    text: "SQLite WAL benchmarks",
    created_at: "2026-12-26T11:35:00.000Z",
    public_metrics: { impression_count: 8500, like_count: 140 },
  },
  {
    id: "mt-stale",
    text: "Old 5h post",
    created_at: "2026-12-26T06:00:00.000Z",
    public_metrics: { impression_count: 50_000, like_count: 900 },
  },
];

const MOCK_X_REPLIES = [
  {
    id: "r-10",
    text: "You forgot busy_timeout = 5000ms!",
    created_at: "2026-12-26T11:40:00.000Z",
    public_metrics: { like_count: 12 },
  },
];

function jsonResp(payload: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

export function makeMockXApiFetch() {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/users/by/username/")) {
      return jsonResp({ data: MOCK_X_PROFILE });
    }
    if (url.includes("/users/u-501/tweets")) {
      return jsonResp({ data: MOCK_X_POSTS });
    }
    if (url.includes("conversation_id%3A")) {
      return jsonResp({ data: MOCK_X_REPLIES });
    }
    if (url.includes("/tweets/search/recent")) {
      return jsonResp({ data: MOCK_X_TRAINS });
    }
    return Promise.resolve(new Response("Not Found", { status: 404 }));
  });
}
