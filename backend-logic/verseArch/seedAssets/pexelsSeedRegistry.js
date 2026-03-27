function uniqueStrings(values) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean))];
}

function family(key, label, variants) {
  return {
    key: String(key || "").trim(),
    label: String(label || key || "").trim(),
    variants: uniqueStrings(variants),
  };
}

export const PEXELS_AESTHETIC_FAMILY_REGISTRY = [
  family("grunge", "Grunge", [
    "grunge outfit",
    "grunge fashion editorial",
    "grunge aesthetic portrait",
    "grunge bedroom decor",
  ]),
  family("goth", "Goth", [
    "goth outfit",
    "goth makeup editorial",
    "goth fashion portrait",
    "goth room decor",
  ]),
  family("scene", "Scene", [
    "scene fashion",
    "scene hair style",
    "scene outfit portrait",
    "scene aesthetic bedroom",
  ]),
  family("cybercore", "Cybercore", [
    "cybercore fashion",
    "cybercore aesthetic portrait",
    "digital dystopia style",
    "neon futuristic outfit",
  ]),
  family("y2k", "Y2K", [
    "y2k fashion",
    "y2k outfit editorial",
    "y2k aesthetic portrait",
    "y2k bedroom decor",
  ]),
  family("dark-academia", "Dark Academia", [
    "dark academia outfit",
    "dark academia fashion",
    "dark academia aesthetic",
    "dark academia room",
  ]),
  family("light-academia", "Light Academia", [
    "light academia outfit",
    "light academia fashion",
    "light academia aesthetic portrait",
    "light academia room decor",
  ]),
  family("egirl", "Egirl", [
    "egirl makeup",
    "egirl outfit",
    "egirl fashion portrait",
    "egirl aesthetic room",
  ]),
  family("emo", "Emo", [
    "emo outfit",
    "emo fashion portrait",
    "emo makeup editorial",
    "emo bedroom aesthetic",
  ]),
  family("punk", "Punk", [
    "punk fashion",
    "punk outfit editorial",
    "punk portrait",
    "punk room decor",
  ]),
  family("soft-girl", "Soft Girl", [
    "soft girl outfit",
    "soft girl fashion portrait",
    "soft girl aesthetic",
    "soft girl bedroom decor",
  ]),
  family("coquette", "Coquette", [
    "coquette outfit",
    "coquette fashion portrait",
    "coquette bedroom decor",
    "coquette aesthetic editorial",
  ]),
  family("alt-fashion", "Alt Fashion", [
    "alt fashion outfit",
    "alternative fashion portrait",
    "alt style editorial",
    "alt fashion aesthetic",
  ]),
  family("streetwear", "Streetwear", [
    "streetwear fashion",
    "streetwear portrait",
    "streetwear outfit editorial",
    "urban streetwear style",
  ]),
  family("minimalist", "Minimalist", [
    "minimalist fashion",
    "minimalist portrait",
    "minimalist interior",
    "minimalist aesthetic room",
  ]),
  family("rustic", "Rustic", [
    "rustic interior",
    "rustic home decor",
    "rustic lifestyle portrait",
    "rustic aesthetic room",
  ]),
  family("cottagecore", "Cottagecore", [
    "cottagecore outfit",
    "cottagecore fashion portrait",
    "cottagecore room decor",
    "cottagecore aesthetic",
  ]),
  family("fairycore", "Fairycore", [
    "fairycore fashion",
    "fairycore outfit portrait",
    "fairycore aesthetic",
    "fairycore room decor",
  ]),
  family("angelcore", "Angelcore", [
    "angelcore outfit",
    "angelcore portrait",
    "angelcore aesthetic fashion",
    "angelcore room decor",
  ]),
  family("weirdcore", "Weirdcore", [
    "weirdcore aesthetic",
    "weirdcore portrait",
    "weirdcore room decor",
    "weird surreal style",
  ]),
  family("dreamcore", "Dreamcore", [
    "dreamcore aesthetic",
    "dreamcore portrait",
    "dreamcore room",
    "dreamy surreal fashion",
  ]),
  family("kidcore", "Kidcore", [
    "kidcore fashion",
    "kidcore outfit portrait",
    "kidcore bedroom decor",
    "kidcore aesthetic",
  ]),
  family("vaporwave", "Vaporwave", [
    "vaporwave aesthetic",
    "vaporwave room decor",
    "vaporwave portrait",
    "retro neon style",
  ]),
  family("synthwave", "Synthwave", [
    "synthwave aesthetic",
    "synthwave portrait",
    "synthwave neon nightlife",
    "retro futuristic fashion",
  ]),
  family("techwear", "Techwear", [
    "techwear fashion",
    "techwear outfit",
    "techwear portrait",
    "futuristic streetwear style",
  ]),
  family("boho", "Boho", [
    "boho fashion",
    "boho outfit portrait",
    "boho room decor",
    "bohemian aesthetic",
  ]),
  family("indie-sleaze", "Indie Sleaze", [
    "indie sleaze fashion",
    "indie sleaze portrait",
    "indie sleaze nightlife",
    "indie sleaze outfit",
  ]),
  family("vintage", "Vintage", [
    "vintage fashion portrait",
    "vintage outfit",
    "vintage room decor",
    "vintage editorial style",
  ]),
  family("retro-pop", "Retro Pop", [
    "retro pop fashion",
    "retro pop portrait",
    "retro pop room decor",
    "retro colorful editorial",
  ]),
  family("editorial-fashion", "Editorial Fashion", [
    "editorial fashion portrait",
    "high fashion editorial",
    "fashion magazine portrait",
    "avant editorial style",
  ]),
  family("industrial", "Industrial", [
    "industrial interior",
    "industrial fashion portrait",
    "industrial room decor",
    "industrial aesthetic",
  ]),
  family("romantic-goth", "Romantic Goth", [
    "romantic goth fashion",
    "romantic goth portrait",
    "romantic goth outfit",
    "romantic goth decor",
  ]),
  family("dark-feminine", "Dark Feminine", [
    "dark feminine style",
    "dark feminine portrait",
    "dark feminine outfit",
    "dark feminine editorial fashion",
  ]),
  family("maximalist", "Maximalist", [
    "maximalist fashion",
    "maximalist portrait",
    "maximalist interior",
    "maximalist room decor",
  ]),
  family("clean-girl", "Clean Girl", [
    "clean girl aesthetic",
    "clean girl makeup",
    "clean girl outfit",
    "clean girl room decor",
  ]),
  family("soft-grunge", "Soft Grunge", [
    "soft grunge outfit",
    "soft grunge portrait",
    "soft grunge fashion editorial",
    "soft grunge bedroom decor",
  ]),
  family("mall-goth", "Mall Goth", [
    "mall goth fashion",
    "mall goth outfit",
    "mall goth portrait",
    "mall goth style editorial",
  ]),
  family("goblincore", "Goblincore", [
    "goblincore fashion",
    "goblincore aesthetic",
    "goblincore room decor",
    "mossy fantasy style",
  ]),
  family("clowncore", "Clowncore", [
    "clowncore fashion",
    "clowncore portrait",
    "clowncore room decor",
    "surreal colorful style",
  ]),
  family("metalhead", "Metalhead", [
    "metalhead fashion",
    "metalhead portrait",
    "metalhead outfit",
    "heavy metal style editorial",
  ]),
  family("preppy", "Preppy", [
    "preppy fashion",
    "preppy outfit",
    "preppy portrait",
    "preppy room decor",
  ]),
  family("avant-garde-fashion", "Avant Garde Fashion", [
    "avant garde fashion",
    "avant garde portrait",
    "experimental fashion editorial",
    "avant style portrait",
  ]),
  family("harajuku", "Harajuku", [
    "harajuku fashion",
    "harajuku outfit",
    "harajuku portrait",
    "tokyo street fashion",
  ]),
  family("visual-kei", "Visual Kei", [
    "visual kei fashion",
    "visual kei portrait",
    "visual kei outfit",
    "jrock style editorial",
  ]),
  family("luxury-streetwear", "Luxury Streetwear", [
    "luxury streetwear",
    "luxury streetwear portrait",
    "designer streetwear outfit",
    "premium street style editorial",
  ]),
  family("baroque-interior", "Baroque Interior", [
    "baroque interior",
    "baroque room decor",
    "ornate luxury room",
    "baroque aesthetic interior",
  ]),
  family("moody-interior", "Moody Interior", [
    "moody interior",
    "moody room decor",
    "dark moody home",
    "moody aesthetic room",
  ]),
  family("cyberpunk-fashion", "Cyberpunk Fashion", [
    "cyberpunk fashion",
    "cyberpunk streetwear",
    "cyberpunk portrait",
    "neon dystopia fashion",
  ]),
  family("urban-decay", "Urban Decay", [
    "urban decay",
    "abandoned city aesthetic",
    "urban decay portrait",
    "gritty industrial city",
  ]),
  family("neon-nightlife", "Neon Nightlife", [
    "neon nightlife",
    "nightclub neon portrait",
    "neon city fashion",
    "nightlife aesthetic",
  ]),
  family("romantic-academia", "Romantic Academia", [
    "romantic academia outfit",
    "romantic academia fashion",
    "romantic academia room",
    "romantic academia portrait",
  ]),
  family("witchy-fashion", "Witchy Fashion", [
    "witchy fashion",
    "witchy outfit",
    "witchy portrait",
    "witchy room decor",
  ]),
  family("pastel-goth", "Pastel Goth", [
    "pastel goth fashion",
    "pastel goth outfit",
    "pastel goth portrait",
    "pastel goth room decor",
  ]),
  family("biker-style", "Biker Style", [
    "biker style fashion",
    "biker outfit portrait",
    "motorcycle street style",
    "leather biker fashion",
  ]),
  family("rockstar-aesthetic", "Rockstar Aesthetic", [
    "rockstar aesthetic",
    "rockstar fashion portrait",
    "rock musician style",
    "stage glamour portrait",
  ]),
  family("old-money", "Old Money", [
    "old money style",
    "old money fashion",
    "old money portrait",
    "luxury classic interior",
  ]),
  family("futurist-style", "Futurist Style", [
    "futurist style",
    "futuristic fashion portrait",
    "future style editorial",
    "sleek futuristic interior",
  ]),
  family("editorial-portrait", "Editorial Portrait", [
    "editorial portrait",
    "fashion portrait",
    "moody editorial portrait",
    "studio portrait fashion",
  ]),
  family("underground-club-fashion", "Underground Club Fashion", [
    "underground club fashion",
    "clubwear portrait",
    "dark club style",
    "nightclub fashion editorial",
  ]),
];

export function getPexelsAestheticFamilyRegistry() {
  return PEXELS_AESTHETIC_FAMILY_REGISTRY.map((entry) => ({
    key: entry.key,
    label: entry.label,
    variants: [...entry.variants],
  }));
}
