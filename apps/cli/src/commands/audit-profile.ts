import { auditStrangerPosts, evaluateProfileMatch, lintProfileBio } from "@x-guru/core";
import type { Command } from "commander";
import { type CliContext, readFileOrInlineText } from "../context.js";

function registerAuditSf(program: Command, ctx: CliContext): void {
  program
    .command("audit")
    .description("Account & content audits")
    .command("sf [texts...]")
    .description("Run Ch 1 Stranger vs Friend (S/F) 2-minute audit on last 10 posts")
    .option("--file <path>", "Blank-line-separated file of posts")
    .action((texts: string[], opts: { file?: string }, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        if (opts.file !== undefined) {
          const fromFile = readFileOrInlineText(undefined, opts.file)
            .split(/\r?\n\s*\r?\n/u)
            .map((s) => s.trim())
            .filter((s) => s.length > 0);
          return auditStrangerPosts(fromFile);
        }
        const targets =
          texts.length > 0
            ? texts
            : db.repos.posts
                .listPosts({ status: "published" })
                .slice(0, 10)
                .map((p) => p.body);
        return auditStrangerPosts(targets);
      });
      ctx.emit(
        cmd,
        payload,
        `S/F Audit: ${String(payload.strangerCount)} S / ${String(payload.friendCount)} F`,
      );
    });
}

function registerProfileAudit(profileCmd: Command, ctx: CliContext): void {
  profileCmd
    .command("audit")
    .description("Run Ch 4 2-Second Profile Match Scanner")
    .option("--bio <text>", "Bio text override")
    .option("--face <bool>", "Face bigger than background (true/false)")
    .option("--reader-bio <bool>", "Bio states reader benefit (true/false)")
    .option("--pinned <bool>", "4-line intro pinned (true/false)")
    .option("--top-five <bool>", "Top 5 posts match hook (true/false)")
    .action(
      (
        opts: {
          bio?: string;
          face?: string;
          readerBio?: string;
          pinned?: string;
          topFive?: string;
        },
        cmd: Command,
      ) => {
        const result = ctx.withDb(cmd, (db) => {
          const profile = db.repos.profile.getOrCreateProfile();
          const pinnedIntro = db.repos.vault.getPinnedIntro();
          const bioText = opts.bio ?? profile.bio;
          return evaluateProfileMatch({
            faceBiggerThanBackground:
              opts.face === undefined ? profile.avatarPath !== null : opts.face === "true",
            readerBenefitBio:
              opts.readerBio === undefined ? bioText.trim().length > 0 : opts.readerBio === "true",
            pinnedFourLines:
              opts.pinned === undefined
                ? pinnedIntro !== undefined || profile.pinnedPostId !== null
                : opts.pinned === "true",
            topFivePostsMatch: opts.topFive === undefined ? true : opts.topFive === "true",
            bioText,
          });
        });
        ctx.emit(cmd, result, `Profile Match: ${String(result.score)}/${String(result.total)}`);
      },
    );
}

function registerProfileFunnel(profileCmd: Command, ctx: CliContext): void {
  profileCmd
    .command("funnel")
    .description("Audit Ch 17 1-sentence bio/product funnel and off-platform conversions")
    .option("--bio <text>", "Bio text override")
    .action((opts: { bio?: string }, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        const profile = db.repos.profile.getOrCreateProfile();
        const pinned = db.repos.vault.getPinnedIntro() ?? null;
        const bioText = opts.bio ?? profile.bio;
        const conversions = db.repos.operations.listOffPlatformConversions();
        return {
          handle: profile.handle,
          bioText,
          bioLint: lintProfileBio(bioText),
          hasPinnedIntro: pinned !== null || profile.pinnedPostId !== null,
          conversionsCount: conversions.length,
          totalClicks: conversions.reduce((acc, item) => acc + item.clicks, 0),
          totalSignups: conversions.reduce((acc, item) => acc + item.signups, 0),
        };
      });
      ctx.emit(cmd, payload, `Profile Funnel: clicks=${String(payload.totalClicks)}`);
    });
}

export function registerAuditProfileCommands(program: Command, ctx: CliContext): void {
  registerAuditSf(program, ctx);
  const profileCmd = program.command("profile").description("Profile match & funnel audits");
  registerProfileAudit(profileCmd, ctx);
  registerProfileFunnel(profileCmd, ctx);
}
