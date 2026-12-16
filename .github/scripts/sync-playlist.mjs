import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";

const languages = new Set(["中文", "台語", "粵語", "英文", "韓文", "日文", "越南文"]);
const seedPattern = /(<script id="seed" type="application\/json">)([\s\S]*?)(<\/script>)/;
const template = (await readFile("public-template/index.html", "utf8")).replaceAll("\r\n", "\n");
if (!template.includes("titleWithoutVersion(song.title)") || !template.includes("titleLength(baseTitle)") ||
  !template.includes('return "艾薇塔";')) {
  throw new Error("The public template is missing version-aware title grouping");
}
if (!template.includes("var(--copy-icon-surface, #fff7df)")) {
  throw new Error("The public template is missing themed copy icons");
}
if (!template.includes("<title>北村歌單</title>")) {
  throw new Error("The public playlist has an unexpected title");
}
if (!template.includes('<dialog id="site-menu"') || !template.includes('id="open-site-menu"') || !template.includes('id="site-home"') ||
  !template.includes('href="https://lili-songbook.easyarena3.chatgpt.site/requests"')) {
  throw new Error("The public playlist is missing the saved-request lookup link");
}
if (!/<dialog id="site-menu"[\s\S]*?id="daily-fortune"[\s\S]*?id="draw-fortune"[\s\S]*?<\/dialog>/.test(template) || !template.includes('id="fortune-shaker"') || !template.includes("/api/fortune-reset")) {
  throw new Error("The public template is missing the daily fortune draw");
}
if (!template.includes('href="https://lili-songbook.easyarena3.chatgpt.site/mailbox"')) {
  throw new Error("The public playlist is missing the song mailbox link");
}
if (!template.includes('<details id="artist-directory"')) {
  throw new Error("The public playlist is missing the collapsible artist list");
}
if (!template.includes('id="artist-buttons" class="artist-directory-columns"') ||
  !template.includes("artist-category-toggle") || !template.includes("aria-expanded")) {
  throw new Error("The public playlist is missing the grouped artist list");
}
if (!/<select id="artist"><\/select><\/label>\s*<details id="artist-directory"/.test(template) ||
  !template.includes('"全部歌手"')) {
  throw new Error("The singer dropdown must be available above the collapsible artist list");
}
if (!template.includes('<details id="draw-history"')) {
  throw new Error("The public playlist is missing the collapsible draw history");
}
if (!template.includes('id="draw-preview"') || !template.includes("const drawDuration = 3500;")) {
  throw new Error("The public playlist is missing the draw animation");
}
if (!template.includes("clipboard.writeText(song.title)") || !template.includes("copySongTitle(result.song)") ||
  !template.includes('"copy-icon"') ||
  !/\.copy-song-title\s*\{[^}]*background: transparent; border: 0;/.test(template)) {
  throw new Error("The public playlist is missing the song title copy button");
}
if (!template.includes('class="song-filters radio-filters"') || !template.includes('id="language-buttons"') || !template.includes(".filter-chips {\n    display: flex;\n    flex-wrap: wrap;") || !template.includes('id="library-title"')) {
  throw new Error("The public playlist is missing its header or library layout");
}
if (!template.includes('id="clear-filters"') || !template.includes('href="#library-results"') ||
  !/<dialog id="site-menu"[\s\S]*?id="favorite-filter"[\s\S]*?<\/dialog>/.test(template) ||
  !template.includes('control.className = "favorite-song"')) {
  throw new Error("The public playlist is missing its search result controls");
}
if (!template.includes(".playlist-header::before,") || !template.includes("center 31% / cover") || !template.includes("align-content: space-between;")) {
  throw new Error("The public playlist is missing its header photo");
}
if (!template.includes('id="daily-fortune" hidden') || !template.includes("fortunePanel.hidden = visible === false")) {
  throw new Error("The daily fortune visibility setting is missing");
}
if (!template.includes('id="playlist-wishlist"') || !template.includes("/api/wishlist") || !template.includes("wishlist-photo-frame") || !template.includes("wishlist-price") || !template.includes("aspect-ratio: 1; overflow: hidden;")) {
  throw new Error("The public wishlist is missing");
}
if (!template.includes(".wishlist-coin::after") || !template.includes("at 42% 34%")) {
  throw new Error("Missing the four-toe wishlist paw-print coin");
}
if (!template.includes('wishlistTrack.setPointerCapture') || !template.includes('grid-auto-columns: minmax(0, calc((100% - 2 * var(--wishlist-gap)) / 3))')) {
  throw new Error("Missing the draggable three-card wishlist layout");
}
if (!template.includes("first.coins - second.coins")) throw new Error("Missing wishlist price sorting");
if (!template.includes("font-size: .72rem; white-space: nowrap;")) throw new Error("Missing single-line wishlist price style");
if (!template.includes('var request = new XMLHttpRequest();') || !template.includes('https://kitamura-visits.amy104009.workers.dev/visit') || !template.includes('kitamura-cloudflare-visit-v1')) throw new Error("Missing playlist visit recording");
const fortuneList = template.match(/const fortunes = \[([\s\S]*?)\n\];/)?.[1];
if ((fortuneList?.match(/^\s*\["/gm)?.length ?? 0) < 40) {
  throw new Error("Expected at least 40 daily fortune readings in the public template");
}
if (!template.includes("https://lili-songbook.easyarena3.chatgpt.site/api/header-photo") ||
  !template.includes("/api/header-photo-position")) {
  throw new Error("The public template is missing the custom title photo");
}
const background = await readFile("public-template/playlist-background.jpg");
if (!/\.photo-background \{[^}]*opacity: \.3;/.test(template)) {
  throw new Error("The page backdrop must use 30% opacity");
}
const pageBackground = await readFile("public-template/playlist-page-background.jpg");
if (!template.includes('<details id="new-song-announcements"') ||
  !template.includes("songsById.get(id)).filter(Boolean).slice(0, 4)") ||
  !template.includes('id="announcements-title"') || !template.includes('<ul class="announcement-list" id="new-songs"')) {
  throw new Error("The public template is missing the new songs announcement board");
}
const response = await fetch("https://lili-songbook.easyarena3.chatgpt.site/api/songs", {
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error(`Playlist request failed: ${response.status}`);
const { songs, revision, announcements, message = "", messageTwo = "",
  marqueeStyle = { height: "medium", size: "medium", font: "sans" },
  dailyPicks = null,
  hiddenLanguages = [] } = await response.json();
if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(songs) ||
  songs.length > 2000 || !songs.every((song) => song &&
    Number.isSafeInteger(song.id) && song.id > 0 &&
    typeof song.title === "string" && typeof song.artist === "string" &&
    (song.language === undefined || languages.has(song.language)) &&
    (song.genre === undefined || (typeof song.genre === "string" && song.genre.length > 0 && song.genre.length <= 40 &&
      song.genre === song.genre.trim() && !/\p{Cc}/u.test(song.genre)))) ||
  new Set(songs.map((song) => song.id)).size !== songs.length) {
  throw new Error("The published playlist endpoint returned unexpected data");
}
if (!seedPattern.test(template)) throw new Error("The page template is missing its embedded playlist");
const seed = JSON.stringify(songs.map(({ id, title, artist, language, genre }) => ({ id, title, artist, language, genre }))).replaceAll("<", "\\u003c");
const announcementPattern = /(<script id="announcement-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!announcementPattern.test(template) || !announcements ||
  !Number.isSafeInteger(announcements.lastAddedAt) || !Array.isArray(announcements.ids) ||
  !announcements.ids.every(Number.isSafeInteger)) {
  throw new Error("Announcement metadata is missing or invalid");
}
const notice = JSON.stringify({ lastAddedAt: announcements.lastAddedAt, ids: announcements.ids });
if (!template.includes("function titleLength(title)") || !template.includes("function isEnglishTitle(title)")) {
  throw new Error("The public playlist is missing the title length and English song grouping");
}
const messagePattern = /(<script id="playlist-message-data" type="application\/json">)[\s\S]*?(<\/script>)/;
const messageTwoPattern = /(<script id="playlist-message-two-data" type="application\/json">)[\s\S]*?(<\/script>)/;
const stylePattern = /(<script id="marquee-style-data" type="application\/json">)[\s\S]*?(<\/script>)/;
const dailyPicksPattern = /(<script id="daily-picks-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!template.includes('id="daily-picks"') || !template.includes('<ul id="daily-picks-list"') ||
  !dailyPicksPattern.test(template) || (dailyPicks !== null &&
  (!Number.isSafeInteger(dailyPicks.updatedAt) || dailyPicks.updatedAt <= 0 ||
    !Array.isArray(dailyPicks.picks) || dailyPicks.picks.length !== 5 ||
    !dailyPicks.picks.every((pick) => typeof pick?.title === "string" && typeof pick.artist === "string")))) {
  throw new Error("Daily song recommendations are invalid");
}
if (template.includes('id="marquee-pause"') || !messagePattern.test(template) || !messageTwoPattern.test(template) ||
  [message, messageTwo].some((value) => typeof value !== "string" || value.length > 300)) {
  throw new Error("Playlist message is missing or invalid");
}
const visibilityPattern = /(<script id="language-visibility-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!visibilityPattern.test(template) || !Array.isArray(hiddenLanguages) ||
  !hiddenLanguages.every((language) => language === "未分類" || languages.has(language))) {
  throw new Error("Playlist language visibility is invalid");
}
const wishlistPattern = /(<script id="wishlist-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!wishlistPattern.test(template)) throw new Error("The wishlist snapshot slot is missing");
const wishlistApi = "https://lili-songbook.easyarena3.chatgpt.site/api/wishlist";
const wishlistResponse = await fetch(wishlistApi, { signal: AbortSignal.timeout(15000) });
if (!wishlistResponse.ok) throw new Error(`Wishlist request failed: ${wishlistResponse.status}`);
const { gifts } = await wishlistResponse.json();
if (!Array.isArray(gifts) || gifts.length > 6 || !gifts.every((gift) =>
  Number.isSafeInteger(gift?.id) && gift.id > 0 && typeof gift.name === "string" &&
  Number.isSafeInteger(gift.coins) && gift.coins > 0)) {
  throw new Error("Invalid public wishlist");
}
const wishlistPhotos = await Promise.all(gifts.map(async ({ id, photoVersion = 0 }) => {
  const response = await fetch(`${wishlistApi}/${id}/photo?v=${photoVersion}`, { signal: AbortSignal.timeout(15000) });
  const mime = response.headers.get("content-type");
  if (!response.ok || !["image/png", "image/jpeg"].includes(mime)) {
    throw new Error(`Wishlist gift ${id} photo is unavailable`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 240000) throw new Error("Invalid wishlist photo size");
  const name = `wishlist-${id}-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.${mime === "image/png" ? "png" : "jpg"}`;
  return { name, bytes };
}));
const wishlist = gifts.map(({ id, name, coins, zoom, x, y, photoVersion = 0 }, index) =>
  ({ id, name, coins, zoom, x, y, photoVersion, photo: "./" + wishlistPhotos[index].name }));
const pageBackgroundPattern = /(<script id="page-background-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!pageBackgroundPattern.test(template)) throw new Error("Missing page background settings");
const pageBackgroundApi = "https://lili-songbook.easyarena3.chatgpt.site/api/page-background";
const settingsResponse = await fetch(pageBackgroundApi, { signal: AbortSignal.timeout(15000) });
if (!settingsResponse.ok && settingsResponse.status !== 404) throw new Error("Page background settings unavailable");
const backgroundSettings = settingsResponse.ok ? await settingsResponse.json() :
  { visible: 1, x: 50, y: 43, opacity: 30, custom: 0, photoVersion: 0 };
if (backgroundSettings.theme != null && !["background", "surface", "accent", "ink"].every((key) =>
  typeof backgroundSettings.theme[key] === "string" && /^#[0-9a-f]{6}$/i.test(backgroundSettings.theme[key]))) {
  throw new Error("Invalid public playlist theme");
}
const titleStyle = backgroundSettings.titleStyle;
if (titleStyle != null && (typeof titleStyle.title !== "string" || !titleStyle.title.trim() ||
  titleStyle.title.length > 60 || !["original", "sans", "serif", "kai", "rounded"].includes(titleStyle.font) ||
  ![400, 600, 800].includes(titleStyle.weight) || !Number.isInteger(titleStyle.size) ||
  titleStyle.size < 24 || titleStyle.size > 96)) {
  throw new Error("Invalid public playlist title style");
}
if (!template.includes('id="playlist-youtube"')) throw new Error("The public template is missing the YouTube music player");
if (!template.includes('id="playlist-music-grip"')) throw new Error("The public template is missing the movable music player");
if (!template.includes('controlslist="nodownload"') || !template.includes("playlistYouTube.dataset.embed")) throw new Error("The public template is missing the updated audio controls");
if (!template.includes("function moveMusicDrag(")) throw new Error("The public template is missing music note dragging");
if (!template.includes("settings?.musicFloatVisible")) throw new Error("The public template is missing the music float visibility setting");
if (backgroundSettings.musicOpacity != null &&
  (!Number.isInteger(backgroundSettings.musicOpacity) || backgroundSettings.musicOpacity < 25 || backgroundSettings.musicOpacity > 100)) {
  throw new Error("Invalid music player opacity");
}
if (backgroundSettings.musicUrl != null) {
  const music = new URL(backgroundSettings.musicUrl);
  if (music.protocol !== "https:" || music.username || music.password) throw new Error("Invalid background music URL");
}
let customBackground;
if (backgroundSettings.visible && backgroundSettings.custom) {
  const response = await fetch(`${pageBackgroundApi}/photo?v=${backgroundSettings.photoVersion}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.headers.get("content-type") !== "image/jpeg") throw new Error("Custom page background unavailable");
  customBackground = Buffer.from(await response.arrayBuffer());
  if (!customBackground.length || customBackground.length > 240000) throw new Error("Invalid background image size");
  backgroundSettings.photo = "./page-background-" + createHash("sha256").update(customBackground).digest("hex").slice(0, 16) + ".jpg";
}
const headerSettingsPattern = /(<script id="header-photo-settings" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!headerSettingsPattern.test(template)) throw new Error("Missing title photo settings");
const headerSettingsResponse = await fetch("https://lili-songbook.easyarena3.chatgpt.site/api/header-photo-position", { signal: AbortSignal.timeout(15000) });
if (!headerSettingsResponse.ok) throw new Error("Title photo settings unavailable");
const { position: headerSettings } = await headerSettingsResponse.json();
const publicSettingsData = [
  [headerSettingsPattern, headerSettings],
  [pageBackgroundPattern, backgroundSettings],
  [wishlistPattern, wishlist],
  [messagePattern, message],
  [messageTwoPattern, messageTwo],
  [stylePattern, marqueeStyle],
  [dailyPicksPattern, dailyPicks],
];
const templateWithSettings = publicSettingsData.reduce((html, [pattern, value]) =>
  html.replace(pattern, (_, start, end) => start + JSON.stringify(value).replaceAll("<", "\\u003c") + end), template);
const page = templateWithSettings
  .replace(visibilityPattern, (_, start, end) => start + JSON.stringify(hiddenLanguages) + end)
  .replace(seedPattern, (_, start, __, end) => start + seed + end)
  .replace(announcementPattern, (_, start, end) => start + notice + end);

let unchanged = false;
if (process.env.GITHUB_EVENT_NAME === "schedule") {
  try {
    const publicPage = await fetch("https://amy104009-star.github.io/song/", {
      signal: AbortSignal.timeout(10000),
    });
    if (publicPage.ok && (await publicPage.text()).trim() === page.trim()) {
      const publicBackground = await fetch("https://amy104009-star.github.io/song/playlist-background.jpg", {
        signal: AbortSignal.timeout(10000),
      });
      const publicPageBackground = await fetch("https://amy104009-star.github.io/song/playlist-page-background.jpg", {
        signal: AbortSignal.timeout(10000),
      });
      unchanged = publicBackground.ok && publicPageBackground.ok &&
        Buffer.from(await publicBackground.arrayBuffer()).equals(background) &&
        Buffer.from(await publicPageBackground.arrayBuffer()).equals(pageBackground);
    }
  } catch {
    // If the comparison is unavailable, publish the validated snapshot.
  }
}
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `publish=${!unchanged}\n`);
}
if (!unchanged) {
  await mkdir("site-dist", { recursive: true });
  await writeFile("site-dist/index.html", page);
  if (customBackground) await writeFile("site-dist/" + backgroundSettings.photo, customBackground);
  await Promise.all(wishlistPhotos.map(({ name, bytes }) => writeFile("site-dist/" + name, bytes)));
  await writeFile("site-dist/playlist-background.jpg", background);
  await writeFile("site-dist/playlist-page-background.jpg", pageBackground);
}
console.log(`${songs.length} songs from revision ${revision}${unchanged ? " (unchanged)" : ""}`);
