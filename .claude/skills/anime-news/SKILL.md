---
name: anime-news
description: Build one Anime Chai (@animechai_, anime news for Indian fans) post, from story pick to a checked, rendered post folder - a news card, a card carousel, or a trailer reel. Use whenever asked to make, draft, fix or post anything for the anime page.
---

# Anime Chai post

Read `VOICE.md` and `lessons.md` (project root) first. `lessons.md` overrides this file.

**Page:** Anime Chai (`config.json` brandName/account). **Reader:** an Indian anime fan, 15 to 25, who watches on
Crunchyroll, Netflix or YouTube and wants the news fast plus a laugh. **Goal:** follows and shares.

## Files

| Path | What |
|---|---|
| `posts/<YYYY-MM-DD-slug>/` | One folder per post: `node scripts/new-post.mjs "slug"` (card) or `--reel "slug"` |
| `slides.html` / `reel.html` | The card(s) / the reel, inside the brand frame (`brand/brand.css`, `brand/frame.js`) |
| `facts.md` | Every claim with URL, exact wording and time opened; the art's source and credit |
| `caption.txt` | Caption, in the VOICE.md shape |
| `post.json` | Story, format, scores, chai take, status |
| `assets/` | `art.jpg` (official visual), `clip.mp4` + `still.jpg` for reels |
| `export/NN.jpg` | Rendered cards (`scripts/render.mjs`) |
| `reel/reel.mp4`, `reel/cover.jpg` | Rendered reel (`scripts/reel.mjs`) |
| `scripts/fresh-news.mjs` | Anime headlines from ANN, Crunchyroll News, MAL, Anime Corner and Otaku USA, newest first, with the number of outlets carrying each story |
| `scripts/get-art.mjs` | Saves the full-size image of an official X post as `assets/art.jpg` (official handles only, no login) |
| `scripts/reddit-theories.mjs` | Top fan theories and character stories of the month from the subreddits of the 11 core shows (Apify, cached 20 h in `runs/theories.json`), minus ones already posted |
| `scripts/get-clip.mjs` | Downloads a video from an official X post (official handles only) |
| `scripts/publish.mjs` | Posts to Instagram (dry run by default; `--publish` to post) |

## 1. Find the story

`node scripts/fresh-news.mjs --hours 12`. A story carried by 2 or more outlets is bigger. Also check the official
X accounts in `config.json` trailerClips.officialHandles for new trailers and visuals.

Score each from 1 to 5 on **Fresh** (hours old), **Fandom** (how many Indian fans care: big shonen, Netflix/Crunchyroll
India, Free Fire/BGMI-level gaming crossovers), **Art** (is there an official visual or trailer that stops the scroll?),
**Official** (is it confirmed by the studio, publisher or streamer?) and **Memeable** (does a chai take write itself?).
The highest total wins. India-relevant stories (India release, Hindi dub, India screenings, Indian events) get +3.

Skip reviews, episode recaps, and rumours you can't confirm.

## 2. Pick the format

| Format | When | How |
|---|---|---|
| **News card** (default) | One announcement | 1 slide in `slides.html` |
| **Card carousel** | 2 to 5 related items (a roundup: "Crunchyroll's 2027 list", "VA news") | One `.slide` per item, same layout |
| **Trailer reel** | An official trailer or PV dropped | `--reel`; 8 to 30 s of the clip, text above and below |

| **Fan theory carousel** | The 17:00 IST slot | 3 to 5 slides: hook, the theory in our words, the evidence (chapter/episode refs), chai take verdict |

Mix: about 3 cards for each reel (`config.json` mix), on the 11:00 and 19:00 IST news slots; 17:00 IST is the fan theory.

### Fan theories and character stories (Reddit)

`node --env-file=.env scripts/reddit-theories.mjs` lists them, best first. Pick the top one that is a real
theory or character story (backstory, foreshadowing, hidden meaning, "what if"), not a meme, a rant or a fan-art post.
Open the Reddit post (image posts: read the image) and the chapter or episode it cites.

- **It's a theory, and the card says so.** Tag "FAN THEORY" on every slide; never write it as fact or canon.
- **Our words, their credit.** Summarise in the VOICE.md voice; never copy their sentences or reuse their images.
  Slide 1 and the caption credit "Theory by u/<author> on r/<sub>", and the caption links the post.
- **Art is still official only** (step 4): the show's key visual or official stills, not the Redditor's edit or fan art.
- **Spoilers:** if the theory leans on manga chapters past the anime, or the post is marked spoiler, slide 1 says
  "⚠️ MANGA SPOILERS (ch. N)" and the caption opens with "⚠️ spoilers below".
- End with a question ("Canon by the final arc, or cope?"): comments are what theory posts live on.
- Put the Reddit post id in `post.json` (`redditId`) so the ledger never repeats it.

## 3. Research: a post is a lead, never a source

- Open the article, then the official source it cites (the show's official X account or site, Crunchyroll's
  announcement, the Netflix title page, the publisher). Put every claim in `facts.md` with its URL and exact wording.
- **India check:** find out whether and where it streams in India. If the source's region list leaves India
  out, say that (it's news to this audience).
- Leaks are labelled "leak" or "reportedly" with who leaked them, or cut.

## 4. Art and clips

- Use **official art only**: the key visual or teaser visual from the show's official X account or site, the
  streamer's post, or the publisher's press kit. Get it at full size: for an X post, `node scripts/get-art.mjs <x.com URL> posts/<folder>`
  (prints the post first without a folder, so you can check it).
- Credit it on the card (`.credit`, e.g. "Art: © Garena, KADOKAWA ..." as printed on the visual) and in `facts.md`.
- **Never** AI-generate characters or fake a visual, never use fan art without the artist's written OK, and never
  take another page's edit or video.
- Reel clips come only from official accounts (`node scripts/get-clip.mjs <x.com URL> posts/<folder>`). Use one
  continuous 8 to 30 s stretch (`data-start`/`data-end`) with its own sound. Don't recut it.

## 5. Build

- Card: edit `slides.html`. Use the template's structure: tag, h1 (with `class="s"` or `"xs"` when long), one `.hl`,
  at most one `.box`, `.dek`, one `.chai-take`. Move the art focus with `object-position` so faces aren't cut, and
  move the sticker (inline `top`/`left`, or classes `right` and `top`) so it doesn't cover a face or the show's logo.
- Reel: edit `reel.html`: `.r-top` hook (Title Case, 2 to 3 lines, the show name in yellow), `.r-sub` fact, `.chai-take`.
- Caption and wording: follow `VOICE.md` exactly.

## 6. Render and look

```
node scripts/render.mjs posts/<f>      # cards -> export/NN.jpg
node scripts/reel.mjs posts/<f>        # reel  -> reel/reel.mp4 + reel/cover.jpg
```

Fix every ERROR. Then **open every image with Read at full size** and check that faces aren't cut, the sticker
hides nothing important, the yellow phrase is the key fact, and the text is readable on a phone. For a reel, also pull
frames at the start, middle and end.

## 7. Hand off and post

1. `post.json`: fill in the scores and chaiTake, and set status to **Ready for review**.
1b. **Tracker** (Google Sheet, `config.json` tracker): every story you scored goes in **Story queue** (Decision
   Build / Later / Skip, "Not built: <reason>" in Notes for a Skip), and every built post gets a **Posts** row with
   its links (source, official source, art source), chai take and caption hook. Write by column position from the
   column maps; never write a column marked FORMULA or DO_NOT_WRITE, and never touch "Your notes". After posting,
   fill IG media ID, IG URL and Posted at, and set Status to Posted. If the Sheets connector refuses the file
   (see tracker.accessNote), append the rows to `runs/tracker-pending.md` and tell the user.
2. `approvalMode` in `config.json`:
   - **manual** (current): show the user the image(s) and the caption, then stop. The user approves.
   - **auto** (only after the user says so): once the check is clean and you've looked at every image, set
     status to Approved with `approvedAt`, then run `node --env-file=.env scripts/publish.mjs posts/<f>` (dry
     run) and then add `--publish`.
3. Never type Instagram or Meta passwords anywhere. Publishing uses the Graph API token in `.env` (see README).

## Lessons

Every time the user corrects a post, add to `lessons.md`: the date, their exact words, what was wrong, the
new rule, and which step changed. Then change that step.
