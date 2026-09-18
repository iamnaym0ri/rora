// Fixtures for appearance-onmedia.spec.ts: real photo wallpapers, covers,
// banners and avatars. The stock mocks use flat SVG swatches and no wallpaper
// at all, which is exactly the case where a light theme goes wrong — chrome
// sitting on somebody's picture — so it needs fixtures of its own.
import type { Page } from "@playwright/test";

export const WALLPAPER = "/src/assets/grunge.jpg";

const FRIENDS = [
  { userId: 2001, username: "leahspikes", displayName: "leah spikes", profilePicture: "/src/assets/tech.jpg", presenceStatus: "active" },
  { userId: 2002, username: "hack3r", displayName: "hack3r", profilePicture: "/src/assets/car.jpg", presenceStatus: "idle" },
  { userId: 2003, username: "stargirl", displayName: "stargirl", profilePicture: "", presenceStatus: "offline" },
  { userId: 2004, username: "mangaorbit", displayName: "manga orbit", profilePicture: "", presenceStatus: "inactive" },
];

const PROFILE = {
  core: {
    id: 1001, userId: 1001, username: "visual_user", name: "Visual User",
    bio: "Moodboards and night drives.", profilePicture: "/src/assets/anime.jpg",
    profileVisibility: "public",
  },
  banner: { backgroundImage: WALLPAPER, bannerPicture: "/src/assets/car.jpg" },
  presence: { status: "online", lastActiveAt: "2026-09-17T10:00:00.000Z" },
  stats: { friends: 4, subaccounts: 50, verses: 50, versePosts: 36 },
  content: { items: [], hasMore: false },
  savedContent: { items: [], hasMore: false },
  friends: {
    totalCount: 4,
    friends: [
      { userId: 2001, username: "leahspikes", displayName: "leah spikes", profilePicture: "/src/assets/car.jpg", presenceStatus: "active" },
      { userId: 2002, username: "hack3r", displayName: "hack3r", profilePicture: "/src/assets/tech.jpg", presenceStatus: "idle" },
      { userId: 2003, username: "stargirl", displayName: "stargirl", profilePicture: "", presenceStatus: "offline" },
      { userId: 2004, username: "mangaorbit", displayName: "manga orbit", profilePicture: "", presenceStatus: "dnd" },
    ],
  },
};

const slot = (id: number, verseKey: string, verseName: string, displaySlot: number, banner: string, extra = {}) => ({
  id, verseKey, verseName, displaySlot, state: "active", verseId: id,
  profileData: {
    username: "visual_user", displayName: "missMakim4", bio: "Moodboards.",
    profile_picture: "/src/assets/anime.jpg", banner,
  },
  socialCounts: { followers: 3, following: 3 },
  ...extra,
});

const COCKPIT = {
  visible: [
    slot(9101, "aesthetics", "Aesthetics Verse", 3, "/src/assets/grunge.jpg", { isDefault: true, isPinned: true }),
    slot(9102, "anime", "Anotherr R", 1, ""),
    slot(9103, "car", "Car Verse", 4, "/src/assets/car.jpg", { isPinned: true }),
    slot(9104, "tech", "cvx", 2, ""),
  ],
  overflow: [],
  deactivated: [],
};

const membership = (row: any, members: number, posts: number) => ({
  verseId: row.verseId, available: true, recipeKey: "showcase_wall", recipeLabel: "Verse", isPredefined: true,
  identity: { name: row.verseName, heroImageUrl: row.profileData.banner || "", visibility: "public", accentColor: "#ffffff" },
  viewer: {
    role: "member", isDefault: !!row.isDefault, isPinned: !!row.isPinned, standing: "active",
    subaccount: { username: "visual_user", displayName: "missMakim4", avatarUrl: "/src/assets/anime.jpg", bio: "" },
    joinedAt: "2026-03-01T00:00:00.000Z",
  },
  headline: { members, content: { key: "posts", label: "Posts", value: posts } },
  facts: [],
  details: [
    { key: "role", label: "Your role", value: "Member" },
    { key: "visibility", label: "Visibility", value: "Public" },
    { key: "joined", label: "You joined", value: "Mar 1, 2026" },
  ],
  attention: [],
  controls: [
    { key: "enter", label: "Enter", primary: true },
    { key: "mute", label: "Mute" },
    { key: "unpin", label: "Unpin" },
    { key: "dormant", label: "Go dormant", destructive: true },
  ],
});
const MEMBERSHIPS = Object.fromEntries(COCKPIT.visible.map((row: any, i) => [row.verseId, membership(row, [31, 1, 2, 1][i], [3200, 0, 0, 7][i])]));

export async function installMediaMocks(page: Page) {
  await page.route(/\/rora\/main\/profile\/\d+(\?.*)?$/, (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify(PROFILE),
  }));
  await page.route(/\/rora\/main\/profile\/resolve\/[^/]+$/, (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ canonicalUsername: "visual_user", userId: 1001, isPrivate: false }),
  }));
  await page.route("**/rora/main/overview/poll", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ cockpit: COCKPIT, membershipPayloads: MEMBERSHIPS, mainUnreadCount: 0 }),
  }));
}
