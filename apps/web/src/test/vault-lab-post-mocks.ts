import { evaluateProfileMatch } from "@x-guru/core";
import type { VaultLabPostDto } from "../lib";
import { jsonResponse, type makeProfileResponse } from "./test-helpers";
import { makeSamplePost } from "./vault-lab-fixtures";

export interface ProfilePostMockState {
  profileResp: ReturnType<typeof makeProfileResponse>;
  posts: VaultLabPostDto[];
}

function handleResurrectMutation(
  state: ProfilePostMockState,
  url: string,
  body: Record<string, unknown>,
): Response {
  const id = url.split("/api/posts/")[1]?.split("/")[0] ?? "post-1";
  const source = state.posts.find((p) => p.id === id) ?? state.posts[0] ?? makeSamplePost({ id });
  const nextRetryCount = Math.min(3, (source.retryCount ?? 0) + 1);
  const attemptNumber: 1 | 2 | 3 = nextRetryCount <= 1 ? 1 : nextRetryCount === 2 ? 2 : 3;
  const nextRetryAt = "2027-01-03T12:00:00.000Z";
  const retryPost = makeSamplePost({
    id: `retry-${String(state.posts.length + 1)}`,
    status: "scratch_24h",
    parentPostId: source.id,
    body: body["mode"] === "verbatim" ? source.body : `[REWRITE LINE 1 HOOK]\n${source.body}`,
  });
  return jsonResponse(
    {
      sourcePost: { ...source, retryCount: nextRetryCount, nextRetryAt },
      retryPost,
      attemptNumber,
      maxAttempts: 3,
      nextRetryAt,
    },
    201,
  );
}

export function handleProfileAndPostMutations(
  state: ProfilePostMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/vault/profile-audit") && method === "POST") {
    return jsonResponse(
      evaluateProfileMatch({
        faceBiggerThanBackground: body["faceBiggerThanBackground"] === true,
        readerBenefitBio: body["readerBenefitBio"] === true,
        pinnedFourLines: body["pinnedFourLines"] === true,
        topFivePostsMatch: body["topFivePostsMatch"] === true,
        bioText: typeof body["bioText"] === "string" ? body["bioText"] : "",
      }),
    );
  }
  if (url.includes("/api/profile") && method === "PATCH") {
    state.profileResp = {
      ...state.profileResp,
      profile: {
        ...state.profileResp.profile,
        bio: typeof body["bio"] === "string" ? body["bio"] : state.profileResp.profile.bio,
      },
    };
    return jsonResponse({ profile: state.profileResp.profile });
  }
  if (url.includes("/api/posts/") && url.includes("/resurrect") && method === "POST") {
    return handleResurrectMutation(state, url, body);
  }
  if (url.includes("/api/posts") && method === "POST") {
    const created = makeSamplePost({
      id: `post-${String(state.posts.length + 1)}`,
      status: "scratch_24h",
      seriesName: typeof body["seriesName"] === "string" ? body["seriesName"] : null,
      seriesPart: typeof body["seriesPart"] === "number" ? body["seriesPart"] : null,
      body: typeof body["body"] === "string" ? body["body"] : "Scratch",
    });
    state.posts = [created, ...state.posts];
    return jsonResponse({ post: created }, 201);
  }
  return null;
}
