function firstText(...values) {
  for (const value of values) {
    const text = String(value || "").trim();
    if (text) return text;
  }
  return "";
}

export function normalizeCallProfile(profile = {}) {
  return {
    ...(Number.isSafeInteger(profile.userId) && profile.userId > 0 ? { userId: profile.userId } : {}),
    ...(typeof profile.isFriend === 'boolean' ? { isFriend: profile.isFriend } : {}),
    displayName: firstText(
      profile.displayName,
      profile.display_name,
      profile.name,
      profile.username,
    ),
    username: firstText(profile.username, profile.handle).replace(/^@+/, ""),
    avatar: firstText(
      profile.pfp,
      profile.profilePicture,
      profile.profile_picture,
      profile.avatar,
      profile.avatarUrl,
    ),
    banner: firstText(
      profile.banner,
      profile.bannerPicture,
      profile.banner_picture,
      profile.bannerUrl,
      profile.background,
      profile.backgroundImage,
      profile.background_image,
      profile.backgroundUrl,
    ),
  };
}

export function resolveCallProfile(profilesByIdentity, participant = {}) {
  const identity = String(participant.identity || "").trim();
  const bareIdentity = identity.includes(":") ? identity.split(":").slice(1).join(":") : identity;
  const candidates = [identity, bareIdentity, participant.sid].filter(Boolean);

  let profile = null;
  for (const key of candidates) {
    if (profilesByIdentity instanceof Map) {
      profile = profilesByIdentity.get(String(key));
    } else if (profilesByIdentity && typeof profilesByIdentity === "object") {
      profile = profilesByIdentity[String(key)];
    }
    if (profile) break;
  }

  return normalizeCallProfile(profile || participant);
}
