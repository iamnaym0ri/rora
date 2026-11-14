import { expect, test } from "@playwright/test";

// Release 2.2.18, iMac item 3: a Verse shared in a DM is the owner's profile Verse post, card for card.
const SHOTS = process.env.IMAC_2218_SHOTS || "";

test("item 3: the DM card has the profile card's header, audience line, stats row, Preview Verse and geometry", async ({ page }, info) => {
  await page.route("**/rora/main/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/rora/main/verses/engagement")) return route.fulfill({ json: { items: [{ verseId: 41, stats: { likeCount: 12, commentCount: 3, shareCount: 2, viewerLiked: false }, viewer: { canLike: true } }] } });
    return route.fulfill({ json: {} });
  });
  for (const width of [414, 320]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.goto("/tests/fixtures/imac-2218-cards.html");
    const profile = page.locator('[data-fixture="profile"] .main-profile-verse-card');
    const dm = page.locator('[data-fixture="dm"] .main-profile-verse-card');
    await expect(profile).toBeVisible(); await expect(dm).toBeVisible();
    const read = (root: typeof dm) => root.evaluate((card) => {
      const q = (s: string) => card.querySelector(s) as HTMLElement | null;
      const cs = (el: HTMLElement | null) => (el ? getComputedStyle(el) : null);
      const avatar = q(".main-profile-verse-owner > span, .main-profile-verse-owner > img");
      const actions = q(".main-profile-verse-actions");
      return {
        width: Math.round(card.getBoundingClientRect().width), radius: cs(card)!.borderRadius, padding: cs(q(".main-profile-verse-title-overlay"))!.left,
        avatar: avatar?.textContent || "", avatarBg: cs(avatar)!.backgroundColor, name: q(".main-profile-verse-owner button, .main-profile-verse-owner strong")?.textContent,
        nameLeft: Math.round(q(".main-profile-verse-owner button, .main-profile-verse-owner strong")!.getBoundingClientRect().left - card.getBoundingClientRect().left),
        nameFont: [cs(q(".main-profile-verse-owner button, .main-profile-verse-owner strong"))!.fontSize, cs(q(".main-profile-verse-owner button, .main-profile-verse-owner strong"))!.fontFamily],
        audience: q(".main-profile-verse-title-overlay small")?.textContent?.replace(/\s+/g, " ").trim(), titleFont: cs(q(".main-profile-verse-title-overlay h3"))!.fontSize,
        stats: [...card.querySelectorAll(".main-profile-verse-actions > div > *")].map((el) => el.textContent?.trim()),
        preview: q(".main-profile-verse-preview-btn")?.textContent?.trim(), previewRadius: cs(q(".main-profile-verse-preview-btn"))!.borderRadius,
        actionsHeight: Math.round(actions!.getBoundingClientRect().height),
      };
    });
    const [p, d] = [await read(profile), await read(dm)];
    expect(d).toEqual(p);
    expect(d.audience).toBe("Follows Verse visibility · Public Verse");
    expect(d.avatar).toBe("N");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/item3-cards-${width}-${info.project.name}.png`, fullPage: true });
  }
  await page.locator('[data-fixture="dm"] .main-profile-verse-preview-btn').click();
  expect(await page.evaluate(() => (window as unknown as { fixtureDmPreview?: number }).fixtureDmPreview)).toBe(1);
});

test("item 3: an anonymous Verse keeps its blank avatar and never shows a name or initial", async ({ page }) => {
  await page.route("**/rora/main/**", (route) => route.fulfill({ json: {} }));
  await page.goto("/tests/fixtures/imac-2218-cards.html?view=dm");
  const anonymous = page.locator('[data-fixture="anonymous"] .main-profile-verse-owner > span');
  await expect(anonymous).toHaveClass(/main-verse-anonymous-avatar/);
  await expect(anonymous).toHaveText("");
});
