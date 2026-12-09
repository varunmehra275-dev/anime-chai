# Anime Chai: anime news page kit

Set up on 8 Dec 2026, from the Policy Plainly pipeline. The look follows the reference pages; the voice is our own (see `VOICE.md`).

## Commands

```
npm install
node scripts/fresh-news.mjs --hours 12          # what just broke in anime
node scripts/new-post.mjs "slug words"          # new card post   (--reel for a trailer reel)
node scripts/render.mjs posts/<folder>          # cards -> export/*.jpg + checks
node scripts/reel.mjs posts/<folder>            # reel  -> reel/reel.mp4 + cover.jpg
node scripts/get-clip.mjs <x.com URL> posts/<folder>   # official trailer clip
node --env-file=.env scripts/publish.mjs posts/<folder>            # dry run
node --env-file=.env scripts/publish.mjs posts/<folder> --publish  # post
```

The workflow Claude follows is in `.claude/skills/anime-news/SKILL.md`.

## Connecting Instagram (one time, done by you)

Posting goes through Instagram's official Graph API, not your password. The page needs:

1. An Instagram **Professional account** (Creator or Business): Settings → Account type and tools.
2. A **Facebook Page** linked to it: Instagram Settings → Accounts Centre, or Page settings → Linked accounts.
3. A **Meta app** (developers.facebook.com) with the Instagram Graph API, and a user token with
   `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`. You can reuse
   the Policy Plainly app: add the new Page/IG account to the token.
4. A **Cloudinary** account (free) for public image and video URLs. You can reuse the Policy Plainly one.
5. Copy `.env.example` to `.env` and fill it in, then run:
   `node --env-file=.env scripts/refresh-token.mjs` (gets a 60-day token and fills IG_USER_ID) and
   `node --env-file=.env scripts/check-token.mjs`.

Don't send the Instagram password in chat: the scripts never need it.

## Name

"Anime Chai" / @animechai_ is a placeholder. To rename, change `config.json` (brandName, account) and `HANDLE` in `brand/frame.js`. The logo tag text is also in `frame.js`.
