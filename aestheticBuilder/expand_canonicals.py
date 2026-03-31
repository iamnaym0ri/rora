#!/usr/bin/env python3
"""
Wave 1: Canonical Expansion — 34 new provisional canonical aesthetics.

Loads CLIP ViT-B-32 (laion2b_s34b_b79k), encodes multi-dimensional text prompts,
computes positive centroids with conditional negative correction, validates
pairwise similarity, and inserts into verse_aesthetics_seed.

Usage:
  DATABASE_URL="postgresql://..." python expand_canonicals.py
  python expand_canonicals.py --dry-run   # skip DB insertion
"""

import argparse
import json
import os
import sys
import datetime
import uuid
from pathlib import Path

import numpy as np

# --------------- CLI args ---------------

parser = argparse.ArgumentParser(description="Wave 1 canonical expansion")
parser.add_argument("--dry-run", action="store_true", help="Compute and report only, skip DB writes")
parser.add_argument("--database-url", type=str, default=None, help="Override DATABASE_URL")
parser.add_argument("--report-dir", type=str, default=None, help="Directory for validation report")
ARGS = parser.parse_args()

# --------------- resolve DATABASE_URL ---------------

DATABASE_URL = ARGS.database_url or os.environ.get("DATABASE_URL", "").strip()

if not DATABASE_URL:
    env_path = Path(__file__).resolve().parent.parent / "backend-logic" / ".env"
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            line = line.strip()
            if line.startswith("DATABASE_URL="):
                DATABASE_URL = line.split("=", 1)[1].strip()
                break

if not DATABASE_URL and not ARGS.dry_run:
    print("ERROR: DATABASE_URL not set. Use --database-url, env var, or place in backend-logic/.env")
    sys.exit(1)

# Strip Supavisor-specific params that psycopg doesn't understand
if DATABASE_URL:
    from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
    _parsed = urlparse(DATABASE_URL)
    _params = parse_qs(_parsed.query)
    _params.pop("uselibpqcompat", None)
    _clean_query = urlencode({k: v[0] for k, v in _params.items()})
    DATABASE_URL = urlunparse(_parsed._replace(query=_clean_query))

# --------------- CLIP model ---------------

EMBED_MODEL = "ViT-B-32"
EMBED_PRETRAINED = "laion2b_s34b_b79k"
EMBED_DIM = 512

print(f"[1/12] Loading CLIP model {EMBED_MODEL} ({EMBED_PRETRAINED})...")

import torch
import open_clip

device = "cuda" if torch.cuda.is_available() else "cpu"
model, _, preprocess = open_clip.create_model_and_transforms(
    EMBED_MODEL, pretrained=EMBED_PRETRAINED, device=device
)
tokenizer = open_clip.get_tokenizer(EMBED_MODEL)
model.eval()
print(f"  Model loaded on {device}")

# --------------- helpers ---------------

def encode_text(prompt: str) -> np.ndarray:
    """Encode a single text prompt through CLIP, return L2-normalized 512-dim vector."""
    tokens = tokenizer(prompt)
    if tokens.shape[1] > 77:
        # Split at midpoint, encode both halves, average
        words = prompt.split()
        mid = len(words) // 2
        half1 = " ".join(words[:mid])
        half2 = " ".join(words[mid:])
        v1 = _encode_single(half1)
        v2 = _encode_single(half2)
        avg = (v1 + v2) / 2.0
        avg /= np.linalg.norm(avg) + 1e-12
        return avg
    return _encode_single(prompt)


def _encode_single(text: str) -> np.ndarray:
    tokens = tokenizer(text).to(device)
    with torch.no_grad():
        emb = model.encode_text(tokens)
    emb = emb.squeeze(0).cpu().numpy().astype(np.float64)
    emb /= np.linalg.norm(emb) + 1e-12
    return emb


def compute_centroid(prompts: list[str]) -> np.ndarray:
    """Encode all prompts, average, L2-normalize."""
    vecs = [encode_text(p) for p in prompts]
    centroid = np.mean(vecs, axis=0)
    centroid /= np.linalg.norm(centroid) + 1e-12
    return centroid


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.dot(a, b))


def vec_to_pg_literal(v: np.ndarray) -> str:
    """Format as pgvector literal: '[0.1,0.2,...]'"""
    return "[" + ",".join(f"{x:.8f}" for x in v) + "]"

# --------------- 34 new aesthetics ---------------

NEW_AESTHETICS = [
    {
        "seed_key": "dark_academia",
        "title": "Dark Academia",
        "positive": [
            "dark academia outfit with brown tweed blazer, cream turtleneck, plaid wool skirt, brown leather oxford shoes, antique watch",
            "dark wood library interior with floor-to-ceiling bookshelves, green banker's lamp, leather armchair, old university study room",
            "moody autumn photography in deep browns, olive greens, warm amber, aged sepia tones, overcast rainy atmosphere",
            "leather-bound journals, fountain pen on parchment, stacked old hardcover books, brass desk instruments, crumpled paper",
            "dark academia beauty, natural brow emphasis, soft matte skin, minimal lip tint, tortoiseshell glasses, tousled scholarly hair",
            "dark academia lifestyle inspired by Oxford colleges, classical Greek philosophy texts, Donna Tartt's The Secret History, candlelit studying",
        ],
        "negative": [
            "goth fashion with black lace, heavy eyeliner, chains, punk jewelry, and nightclub energy",
            "light academia with bright white linens, sunlit rooms, pale pastel colors, and airy cheerful mood",
        ],
        "tags": ["dark_academia", "tweed", "library", "scholarly", "moody", "autumn", "sepia", "oxford", "journal", "candlelit"],
    },
    {
        "seed_key": "light_academia",
        "title": "Light Academia",
        "positive": [
            "light academia outfit with white linen blouse, cream pleated trousers, beige cardigan, pearl stud earrings, straw sun hat",
            "sunlit marble library with tall arched windows, white bookshelves, classical columns, warm golden morning light streaming in",
            "warm ivory, soft gold, pale beige, cream white color palette, gentle natural light, watercolor softness, warm photography",
            "pressed wildflowers between book pages, porcelain teacup on saucer, watercolor botanical illustration, linen fabric, handwritten letters",
            "light academia beauty with fresh dewy skin, soft pink lip, loose wavy hair pinned with a pearl clip, gold-rimmed round glasses",
            "light academia aesthetic inspired by Greek poetry, Jane Austen novels, Renaissance art museums, classical music, botanical gardens",
        ],
        "negative": [
            "dark moody interiors with brown leather, heavy candlelight, deep shadows, and brooding atmosphere",
            "minimalist aesthetic with stark white walls, bare concrete, and cold empty modern design",
        ],
        "tags": ["light_academia", "linen", "sunlit", "ivory", "classical", "botanical", "pearl", "watercolor", "poetry", "marble"],
    },
    {
        "seed_key": "cottagecore",
        "title": "Cottagecore",
        "positive": [
            "cottagecore dress in floral calico print, linen apron with hand-embroidered wildflowers, brown leather lace-up boots, straw bonnet",
            "stone country cottage with climbing roses on the walls, vegetable garden with wooden fence, wildflower meadow, rustic kitchen with hanging dried herbs",
            "soft pastoral earth tones, warm sage green, dusty rose, cream, golden wheat, gentle morning dew light, film grain photography",
            "woven wicker basket of freshly picked berries, hand-knitted wool blanket, sourdough bread on cutting board, enamel watering can, wildflower bouquet in mason jar",
            "cottagecore beauty with sun-kissed freckles, braided hair with wildflowers woven in, rosy cheeks, bare minimal makeup, natural wholesome glow",
            "cottagecore lifestyle with handwritten recipes, mushroom foraging, pressing flowers, knitting by the fireplace, tending a herb garden, pastoral slow living",
        ],
        "negative": [
            "urban streetwear with sneakers, hoodies, neon signs, and concrete city backgrounds",
            "goth fashion with black lace, heavy boots, dramatic dark makeup, and nightlife energy",
        ],
        "tags": ["cottagecore", "floral", "pastoral", "wildflower", "rustic", "wicker", "meadow", "herbs", "knitting", "cottage"],
    },
    {
        "seed_key": "coquette",
        "title": "Coquette",
        "positive": [
            "coquette outfit with pink satin ribbon bow in hair, babydoll dress with lace trim, ballet flats, delicate pearl necklace, sheer white stockings",
            "feminine vanity table with vintage perfume bottles, pink velvet jewelry box, ornate gold mirror, scattered rose petals on silk bedsheets",
            "soft blush pink, cream white, dusty rose, champagne gold tones, romantic soft-focus photography, dreamy Parisian feminine mood",
            "satin hair ribbons, lace gloves, porcelain figurines, cherry motifs, heart-shaped sunglasses, French patisserie macarons, love letters with wax seal",
            "coquette beauty with flushed rosy cheeks, glossy pink lips, soft curled hair with ribbon, doe-eyed look, dainty beauty mark, French girl makeup",
            "coquette aesthetic inspired by Lana Del Rey, French feminine elegance, vintage romance novels, girlhood nostalgia, Sofia Coppola's Marie Antoinette",
        ],
        "negative": [
            "soft girl aesthetic with oversized pastel hoodies, plushie toys, kawaii stickers, and cozy innocent childlike energy",
            "dark romance with black velvet corsets, deep red roses, gothic candlelight, and dramatic brooding intensity",
        ],
        "tags": ["coquette", "ribbon", "lace", "blush", "satin", "feminine", "bow", "pearl", "parisian", "babydoll"],
    },
    {
        "seed_key": "cybercore",
        "title": "Cybercore",
        "positive": [
            "cybercore techwear outfit with LED accent strips, black utility vest, reflective visor goggles, fiber optic wiring woven into black fabric",
            "neon-lit server room with rows of blinking equipment, dark tech lab with blue and purple LED strips, transparent holographic display screens",
            "deep black, electric blue, neon purple, matrix green, chrome silver, harsh neon lighting against total darkness, high contrast digital",
            "exposed circuit boards with soldered components, holographic foil textures, matte black hardware, glowing USB cables, chrome mechanical parts",
            "cybercore beauty with geometric face paint in neon, chrome metallic eyeshadow, sharp angular eyeliner, shaved head with LED hair clips",
            "cybercore aesthetic inspired by Blade Runner, Ghost in the Shell, cyberpunk dystopia, augmented reality, wearable technology, digital rebellion",
        ],
        "negative": [
            "vaporwave aesthetic with pastel pink and teal gradients, retro 90s computer graphics, Greek marble busts, and soft nostalgic consumerism",
            "steampunk aesthetic with brass gears, Victorian goggles, leather straps, and industrial revolution era machinery",
        ],
        "tags": ["cybercore", "neon", "LED", "techwear", "holographic", "circuit", "chrome", "cyberpunk", "digital", "futuristic"],
    },
    {
        "seed_key": "vaporwave",
        "title": "Vaporwave",
        "positive": [
            "vaporwave fashion with pastel windbreaker jacket, retro sunglasses, chunky white sneakers, fanny pack, 90s mall-rat outfit in pink and cyan",
            "abandoned 1990s shopping mall interior with palm trees, pink and teal neon lighting, empty escalators, vaporwave retail nostalgia",
            "pink to cyan gradient, pastel purple, warm sunset orange fading to cool blue, VHS scan lines, lo-fi digital compression artifacts, retro nostalgia",
            "old Macintosh computer with system error screen, Greek marble bust with pink lighting, checkerboard floor in teal, retro CD player, pixelated dolphin graphics",
            "vaporwave visual style with Japanese katakana text overlays, Windows 95 dialog boxes, glitchy retro pixel art, old internet browser frames",
            "vaporwave aesthetic of 1990s consumer capitalism nostalgia, dead mall culture, Floral Shoppe album art, early internet, ironic corporate imagery",
        ],
        "negative": [
            "y2k aesthetic with metallic silver, butterfly clips, baby blue, early 2000s pop culture, and teen magazine styling",
            "cybercore with dark neon, circuit boards, dystopian technology, and aggressive futuristic hardware",
        ],
        "tags": ["vaporwave", "retro", "gradient", "mall", "VHS", "glitch", "pastel", "90s", "nostalgia", "pixel"],
    },
    {
        "seed_key": "dreamcore",
        "title": "Dreamcore",
        "positive": [
            "surreal empty suburban room with slightly wrong proportions, familiar childhood space rendered uncanny, soft hazy light through frosted windows",
            "dreamcore color palette of muted pastels, soft fog, slightly overexposed photography, warm desaturated tones, unsettling nostalgic calm",
            "empty swimming pool at twilight with soft blue light, abandoned playground covered in gentle mist, long hallway with too many identical doors",
            "floating ordinary objects in a room, chairs on the ceiling, doors opening to open sky, stairs that lead nowhere, clocks showing impossible times",
            "dreamcore mood of familiar places that feel slightly wrong, liminal spaces between waking and sleeping, gentle surrealism without horror",
        ],
        "negative": [
            "weirdcore aesthetic with heavily glitched distorted images, RGB splitting, corrupted faces, aggressive digital horror, and MS Paint edits",
            "cottagecore aesthetic with sunlit meadows, cozy rustic warmth, flowers, and grounded pastoral reality",
        ],
        "tags": ["dreamcore", "surreal", "liminal", "hazy", "uncanny", "fog", "nostalgic", "floating", "empty", "twilight"],
    },
    {
        "seed_key": "weirdcore",
        "title": "Weirdcore",
        "positive": [
            "weirdcore heavily distorted low-resolution photograph with RGB color channel splitting, warped stretched faces, deep-fried oversaturated digital corruption",
            "weirdcore impossible landscape with melting buildings, sky that is the wrong color, ground that bends upward, nonsensical architecture that hurts to look at",
            "aggressive garish oversaturated colors, red and yellow digital noise, uncomfortable visual static, deliberately ugly and unsettling color combinations",
            "eyes in wrong places on objects, text overlays saying cryptic meaningless messages, MS Paint drawings on top of photographs, broken reality collages",
            "weirdcore internet horror aesthetic, early internet creepypasta images, corrupted nostalgic childhood photos, uncomfortable surrealism designed to disturb",
        ],
        "negative": [
            "dreamcore aesthetic with soft hazy light, gentle calm surrealism, muted pastels, and quiet liminal nostalgia",
            "vaporwave aesthetic with clean pastel gradients, retro consumer nostalgia, and smooth digital art",
        ],
        "tags": ["weirdcore", "distorted", "glitch", "corrupted", "surreal", "creepy", "oversaturated", "RGB", "unsettling", "horror"],
    },
    {
        "seed_key": "goblincore",
        "title": "Goblincore",
        "positive": [
            "goblincore outfit with patched earthy layers, muddy boots, oversized forest-green sweater, pockets full of collected rocks and acorns",
            "dark damp forest floor covered in moss and fallen logs, mushrooms growing on rotting wood, tangled roots, creek bed with smooth stones",
            "shelf of collected oddities with bones, teeth, feathers, jar of dirt, unpolished crystals, snail shells, bird skulls, mushroom specimens in jars",
            "deep forest green, mud brown, wet stone gray, rich earth tones, overcast rainy light, damp organic textures, wild unkempt nature",
            "goblincore lifestyle of hoarding shiny objects, celebrating frogs and snails, feral curiosity about small creatures, anti-pretty nature worship, chaotic collecting",
        ],
        "negative": [
            "cottagecore aesthetic with tidy gardens, fresh baked bread, clean linen, and organized pastoral beauty",
            "fairycore aesthetic with sparkles, translucent wings, delicate flowers, iridescent shimmer, and ethereal gentle beauty",
        ],
        "tags": ["goblincore", "mushroom", "moss", "bones", "forest", "muddy", "feral", "crystals", "frogs", "earthy"],
    },
    {
        "seed_key": "fairycore",
        "title": "Fairycore",
        "positive": [
            "fairycore outfit with flowy translucent layered skirt, flower crown of tiny blossoms, barefoot with ankle bracelets, delicate silver butterfly jewelry",
            "enchanted forest clearing with bioluminescent mushrooms, sunbeams through dense canopy, moss-covered stones with tiny flowers, fairy ring of toadstools",
            "soft iridescent pastels, lavender, mint green, pale pink shimmer, morning dew sparkle, warm forest light, gentle bokeh photography",
            "dewdrops on spiderwebs, translucent butterfly wings, crystal pendants catching light, fairy lights in glass jars, dried pressed flower collections",
            "fairycore beauty with glitter on cheekbones, ethereal soft focus, flowers braided into loose flowing hair, shimmery iridescent eyeshadow, pointed ear cuffs",
            "fairycore inspired by midsummer folklore, woodland sprites, enchanted gardens, Studio Ghibli forest scenes, whimsical nature magic",
        ],
        "negative": [
            "goblincore with dirt, bones, mushrooms on rotting logs, chaotic messy nature hoarding, and feral energy",
            "witchcore with dark candles, spell books, occult symbols, crystals on black velvet, and dark mystical power",
        ],
        "tags": ["fairycore", "butterfly", "iridescent", "enchanted", "glitter", "dewdrop", "whimsical", "fairy", "floral", "sparkle"],
    },
    {
        "seed_key": "emo",
        "title": "Emo",
        "positive": [
            "emo outfit with black skinny jeans, studded belt, band t-shirt, black Converse sneakers with song lyrics written on rubber, wristbands and rubber bracelets",
            "emo bedroom with walls covered in band posters, fairy lights on dark walls, Polaroid photos pinned on string, dark curtains, acoustic guitar in corner",
            "high contrast black and white with pops of red, emotional moody lighting, MySpace-era photography style, deep blacks with dark red accents",
            "messenger bag covered in pins and patches, handwritten song lyrics in notebooks, broken hearts drawn in pen, cassette tapes, fingerless gloves",
            "emo beauty with heavy black eyeliner on both lids, side-swept black hair covering one eye, straightened hair, black nail polish, pale skin",
            "emo aesthetic from 2005-2010 MySpace era, Fall Out Boy and My Chemical Romance, emotional vulnerability, poetry about heartbreak, xoxo scene kid culture",
        ],
        "negative": [
            "scene aesthetic with neon rainbow colored hair, bright kandi bead jewelry, coontails, and hyper-energetic cheerful pose",
            "grunge aesthetic with oversized flannel shirts, ripped baggy jeans, messy unwashed hair, and apathetic slouching attitude",
        ],
        "tags": ["emo", "eyeliner", "skinny_jeans", "band_tee", "MySpace", "heartbreak", "studded", "converse", "moody", "emotional"],
    },
    {
        "seed_key": "punk",
        "title": "Punk",
        "positive": [
            "punk outfit with leather jacket covered in sewn-on patches and metal spikes, tartan plaid bondage pants, tall combat boots, safety pins as jewelry",
            "punk gig venue with paste-up concert posters on brick walls, graffiti-covered alley, DIY zine printing workspace, underground basement show",
            "harsh raw high-contrast, black and red dominant, aggressive typography, gritty unpolished photography, confrontational anti-aesthetic",
            "hand-screened band patches, spiked leather collar, safety pin earrings, spray paint cans, hand-stapled zines, anarchist symbol, Doc Martens soles",
            "punk beauty with tall liberty spike mohawk, shaved sides, facial piercings, dramatic dark eye makeup, deliberately shocking hair colors",
            "punk aesthetic of DIY anti-establishment rebellion, Sex Pistols and The Clash, anti-capitalist zine culture, no-rules confrontation, raw aggressive energy",
        ],
        "negative": [
            "grunge aesthetic with soft flannel, relaxed messy hair, apathetic quiet attitude, and lazy comfortable styling",
            "streetwear aesthetic with clean designer sneakers, branded hoodies, and polished urban luxury",
        ],
        "tags": ["punk", "leather", "spikes", "mohawk", "patches", "zine", "safety_pin", "combat_boots", "rebellion", "DIY"],
    },
    {
        "seed_key": "indie",
        "title": "Indie",
        "positive": [
            "indie outfit with thrifted corduroy jacket, vintage band tee, high-waisted mom jeans, brown leather boots, tote bag with art print, layered necklaces",
            "independent bookstore interior with hand-lettered shelf labels, warm ambient lamps, vinyl record store with crates of albums, small art gallery opening",
            "warm amber, muted earth tones, golden hour film grain, 35mm photography feel, soft desaturated warmth, nostalgic analog quality",
            "Polaroid photographs pinned to cork board, film camera, vinyl records, handwritten journal with doodles, thrift store coffee mug, dog-eared paperback",
            "indie beauty with effortless messy hair, minimal no-makeup look, round tortoiseshell glasses, freckles visible, natural undone casual styling",
            "indie aesthetic of independent music and art, small press poetry, arthouse cinema, farmer's market weekends, curated-but-not-trying creative lifestyle",
        ],
        "negative": [
            "preppy aesthetic with crisp collared polo shirts, bright colors, clean-cut grooming, and polished conventional appearance",
            "minimalist aesthetic with stark monochrome, bare walls, severe geometric simplicity, and intentional emptiness",
        ],
        "tags": ["indie", "vinyl", "thrifted", "corduroy", "film_grain", "bookstore", "analog", "polaroid", "artsy", "vintage_tee"],
    },
    {
        "seed_key": "minimalist",
        "title": "Minimalist",
        "positive": [
            "minimalist outfit with perfectly tailored black trousers, clean white structured shirt, no jewelry, simple leather flats, monochrome palette",
            "minimalist interior with bare white walls, single ceramic vase with one stem, concrete floor, open empty shelf, large window with natural light",
            "stark white, matte black, warm concrete gray, precise negative space, architectural precision, clinical cleanliness, Scandinavian restraint",
            "single object on bare surface, matte ceramic in neutral tone, clean lines, smooth surfaces, empty desk with one item, Japanese zen simplicity",
            "minimalist design with strict grid layouts, sans-serif typography, maximum white space, one accent element, restraint as luxury",
        ],
        "negative": [
            "maximalist aesthetic with bold clashing patterns, cluttered colorful collections, and overwhelming layered visual density",
            "boho aesthetic with macrame, layered jewelry, patterned textiles, and eclectic decorative abundance",
        ],
        "tags": ["minimalist", "monochrome", "clean", "white_space", "tailored", "concrete", "zen", "scandinavian", "structured", "restrained"],
    },
    {
        "seed_key": "old_money",
        "title": "Old Money",
        "positive": [
            "old money outfit with navy cashmere blazer, cream cable-knit sweater, tailored wool trousers, brown leather loafers without socks, no visible logos",
            "old money estate library with mahogany shelves, Persian rugs, oil paintings in gilded frames, wingback leather chairs, fresh cut peonies in crystal vase",
            "muted navy, cream, forest green, burgundy, warm wood brown, understated elegance, quiet wealth signaled through quality not flash",
            "leather-bound first editions, antique pocket watch, monogrammed linen handkerchief, silver cufflinks, hand-stitched Italian leather goods",
            "old money beauty with impeccable natural grooming, subtle pearl earrings, swept-back hair, barely-there natural makeup, effortless polish",
            "old money lifestyle of yacht clubs, equestrian riding, tennis whites, country estates, generational wealth, discretion as principle, never flashy",
        ],
        "negative": [
            "streetwear with bold visible logos, oversized graphic hoodies, limited-edition sneakers, and urban hypebeast culture",
            "mob wife aesthetic with oversized fur coats, chunky gold jewelry, animal print, and loud Italian-American glamour",
        ],
        "tags": ["old_money", "cashmere", "navy", "tailored", "loafers", "mahogany", "understated", "yacht", "equestrian", "heritage"],
    },
    {
        "seed_key": "streetwear",
        "title": "Streetwear",
        "positive": [
            "streetwear outfit with oversized graphic hoodie, baggy cargo pants, limited-edition high-top sneakers, layered chain necklaces, snapback cap, cross-body bag",
            "urban street at night with neon store signs, concrete skateparks, graffiti murals on brick walls, sneaker store with wall display of shoes",
            "bold blacks, white, primary color pops, urban night lighting, flash photography on streets, confident casual energy, city grit",
            "sneaker collection on shelves, skateboard deck with custom graphics, lanyard with keychains, sticker-bombed laptop, puffer jacket nylon texture",
            "streetwear styling with fresh fade haircut, clean sneakers, oversized silhouettes, accessories as statement, relaxed confident urban posture",
            "streetwear culture of sneaker drops, skate influence, hip-hop fashion, Supreme and Stussy, hype culture, urban youth style, street photography",
        ],
        "negative": [
            "old money aesthetic with no logos, quiet cashmere luxury, and deliberate restrained elegance",
            "punk aesthetic with DIY leather patches, metal spikes, anti-establishment aggression, and raw confrontation",
        ],
        "tags": ["streetwear", "sneakers", "hoodie", "cargo", "urban", "skate", "graffiti", "hype", "oversized", "snapback"],
    },
    {
        "seed_key": "kidcore",
        "title": "Kidcore",
        "positive": [
            "kidcore outfit with primary color blocking, bright red overalls, yellow t-shirt, jelly shoes, rainbow hair clips, bead bracelets, colorful plastic accessories",
            "kidcore room with bright primary colored walls, toy building block shelves, crayon drawings pinned up, ball pit, birthday party balloon decorations",
            "saturated primary red, yellow, blue, bright green, bubblegum pink, bold simple colors, cheerful high-energy, Lisa Frank rainbow graphics",
            "colorful plastic beads, smiley face stickers, gummy bear candy, crayons and finger paint, cereal box collection, retro 90s toy nostalgia",
            "kidcore aesthetic of 90s children's television shows, unironic childlike joy, playroom nostalgia, Nickelodeon and Cartoon Network era, bright plastic fun",
        ],
        "negative": [
            "y2k aesthetic with metallic silver, early 2000s tech gadgets, butterfly motifs, and teen pop culture sophistication",
            "pastel goth with muted pastels mixed with spooky dark elements, skulls, and creepy-cute contrast",
        ],
        "tags": ["kidcore", "primary_colors", "rainbow", "playful", "90s_toys", "stickers", "jelly_shoes", "crayons", "bright", "nostalgic"],
    },
    {
        "seed_key": "pastel_goth",
        "title": "Pastel Goth",
        "positive": [
            "pastel goth outfit with black dress layered with pastel lavender cardigan, platform boots with lilac soles, creepy-cute accessories, inverted cross necklace in pink",
            "pastel goth bedroom with black walls decorated with pastel purple fairy lights, cute skull plushies, gothic artwork in candy color frames",
            "pastel lavender, soft pink, mint green combined with stark black, cute-meets-dark contrast, candy-colored spooky, soft grunge meets kawaii",
            "pastel-colored coffin-shaped accessories, cute ghost and bat plushies, holographic chokers, pastel pentagram jewelry, pink and black striped stockings",
            "pastel goth beauty with pastel purple or pink hair, dark eyeliner with pastel eyeshadow, black lipstick with glitter, sweet and spooky blend",
        ],
        "negative": [
            "traditional goth with all-black clothing, heavy dark red and black makeup, no pastel or cute elements, serious dark atmosphere",
            "soft girl with blush pink, plushies, and innocent wholesome energy without any dark gothic elements",
        ],
        "tags": ["pastel_goth", "lavender", "creepy_cute", "platform", "kawaii", "skull", "holographic", "candy", "spooky", "pastel_black"],
    },
    {
        "seed_key": "steampunk",
        "title": "Steampunk",
        "positive": [
            "steampunk outfit with brown leather corset, brass gear brooch, aviator goggles on leather strap, Victorian waistcoat with pocket watch chain, knee-high laced boots",
            "steampunk workshop interior with brass pipes and pressure gauges, Victorian factory with steam vents, airship cockpit with analog instrument panels",
            "warm brass gold, aged brown leather, copper patina, rich mahogany, amber gaslight glow, Industrial Revolution era warmth, analog mechanical warmth",
            "exposed clockwork gear mechanisms, brass telescope, ornate mechanical pocket watch, copper rivets on leather, steam pressure valves, hand-cranked devices",
            "steampunk styling with Victorian-era updo hairstyles, gear-shaped hair accessories, leather wrist cuffs, monocle, top hat with goggles attached",
            "steampunk aesthetic inspired by Jules Verne, H.G. Wells, Victorian science fiction, alternate history where steam technology evolved instead of electricity",
        ],
        "negative": [
            "cybercore with neon LED lights, dark futuristic technology, digital screens, and dystopian high-tech",
            "dark academia with scholarly tweed, old books, and university architecture without mechanical elements",
        ],
        "tags": ["steampunk", "brass", "gears", "goggles", "victorian", "clockwork", "leather", "copper", "airship", "mechanical"],
    },
    {
        "seed_key": "vintage_retro",
        "title": "Vintage Retro",
        "positive": [
            "1950s vintage outfit with polka dot swing dress, red lipstick, cat-eye sunglasses, saddle shoes, high-waisted wide-leg trousers, retro headscarf",
            "retro diner interior with red vinyl booths, chrome bar stools, checkered black and white floor, neon jukebox, Coca-Cola signage",
            "faded Kodachrome film tones, warm amber, cherry red, turquoise, cream, nostalgic Americana, mid-century modern color palette, vintage film grain",
            "rotary dial telephone, old tabletop radio, vinyl record player, classic car tail fins, vintage travel poster, enamel kitchen appliances in mint green",
            "vintage beauty with victory rolls hair, red matte lipstick, winged eyeliner, pin-curl set, classic Hollywood glamour, retro manicured nails",
            "vintage retro lifestyle of 1950s-60s Americana, drive-in movies, sock hops, mid-century modern design, classic diners, nostalgic pre-digital era",
        ],
        "negative": [
            "y2k aesthetic with futuristic metallic silver, early 2000s digital culture, tech gadgets, and millennium pop",
            "vaporwave with 90s digital glitch art, ironic internet culture, pink and teal gradients, and satirical consumerism",
        ],
        "tags": ["vintage", "retro", "1950s", "polka_dot", "diner", "jukebox", "Kodachrome", "Americana", "pin_up", "mid_century"],
    },
    {
        "seed_key": "coastal",
        "title": "Coastal",
        "positive": [
            "coastal outfit with flowing white linen pants, natural straw hat, simple leather sandals, linen button-up shirt, minimal gold jewelry, sun-faded relaxed fit",
            "whitewashed beach cottage with weathered wooden shutters, driftwood on sandy porch, wicker furniture on seaside terrace, ocean visible through open windows",
            "sun-bleached white, sandy beige, soft ocean blue, seafoam green, warm golden hour sunlight, breezy relaxed Mediterranean atmosphere, salt-air warmth",
            "collected seashells on windowsill, nautical rope coil, weathered driftwood, linen curtains blowing in breeze, terracotta pots with sea grass, woven jute rug",
            "coastal beauty with sun-kissed bronzed skin, salt-textured wavy hair, minimal natural makeup, freckles from sun, effortless beach elegance",
        ],
        "negative": [
            "dark academia with dark wood interiors, heavy fabrics, moody scholarly candlelight, and autumn overcast atmosphere",
            "goblincore with dark damp forests, mud, collected bones, mushrooms, and earthy dark woodland",
        ],
        "tags": ["coastal", "beach", "linen", "seashell", "driftwood", "nautical", "seaside", "sandy", "ocean", "breezy"],
    },
    {
        "seed_key": "royalcore",
        "title": "Royalcore",
        "positive": [
            "royalcore gown with gold embroidered bodice, full brocade ball skirt, jeweled tiara, dramatic velvet cape, ornate cameo brooch at the throat",
            "palace ballroom with massive crystal chandelier, gilded ceiling fresco, marble columns, deep burgundy velvet curtains, candlelit grand staircase",
            "rich burgundy, deep royal purple, gold leaf, emerald green, opulent jewel tones, warm candlelight on gold surfaces, baroque excess, regal grandeur",
            "golden crown on velvet cushion, ornate gilded picture frame, brocade fabric with gold thread, crystal wine goblet, wax-sealed royal decree",
            "royalcore beauty with elaborate updo adorned with pearls, dramatic eye makeup in gold and burgundy, statement jeweled earrings, regal bearing",
            "royalcore inspired by Versailles, Marie Antoinette, Tudor court paintings, Renaissance royal portraiture, opulent monarchical excess as aesthetic",
        ],
        "negative": [
            "old money aesthetic with deliberate understated quiet luxury, no visible excess, and tasteful subtle restraint",
            "dark romance with intimate candlelit bedrooms, personal romantic passion, and gothic love story mood",
        ],
        "tags": ["royalcore", "gold", "crown", "velvet", "baroque", "chandelier", "brocade", "tiara", "palace", "regal"],
    },
    {
        "seed_key": "angelcore",
        "title": "Angelcore",
        "positive": [
            "angelcore outfit with flowing white organza dress, white feathered accessories, pearl headpiece, delicate gold chain belt, sheer ethereal fabric layers",
            "heavenly space with soft clouds, golden sunbeams through stained glass, white marble angel statues, cathedral ceiling with painted cherubs",
            "pure white, celestial gold, soft pearlescent shimmer, divine backlit glow, heavenly overexposed photography, sacred serenity",
            "white feathered wings, golden halo prop, white roses, dove imagery, Renaissance cherub painting details, pearl rosary, opalescent fabrics",
            "angelcore beauty with luminous glowing skin, white and gold shimmer highlight, soft blonde or white hair, innocent doe eyes, heavenly radiance",
        ],
        "negative": [
            "witchcore with black candles, dark crystals, spell books, occult symbols, and dark mystical pagan energy",
            "ethereal aesthetic with moody mist, Pre-Raphaelite painting mood, and ambiguous otherworldly beauty without specific religious imagery",
        ],
        "tags": ["angelcore", "wings", "halo", "celestial", "white", "cherub", "divine", "pearl", "heavenly", "gold"],
    },
    {
        "seed_key": "witchcore",
        "title": "Witchcore",
        "positive": [
            "witchcore outfit with long black flowing dress, crescent moon pendant, layered silver rings with crystals, black wide-brim pointed hat, lace-up boots",
            "dark apothecary room with shelves of glass potion bottles, dried herb bundles hanging from ceiling, black candles dripping wax, old spell books open on table",
            "deep black, dark purple, forest green, candlelight amber, full moon silver, mystical darkness, occult ritual atmosphere, dark feminine power",
            "tarot cards spread on black velvet, crystal ball with smoky interior, mortar and pestle with ground herbs, pentagram drawn in chalk, amethyst and obsidian crystals",
            "witchcore beauty with dark berry lipstick, smoky dramatic eyes, long dark nails, wild dark hair, silver moon phase hair pins, mystical allure",
            "witchcore aesthetic of modern witchcraft, pagan rituals, herbal medicine, moon worship, tarot reading, reclaimed feminine occult power",
        ],
        "negative": [
            "angelcore with white wings, halos, divine golden light, heavenly purity, and sacred Christian imagery",
            "goth with punk influences, urban nightclub leather, chains, and industrial music culture",
        ],
        "tags": ["witchcore", "tarot", "moon", "crystal", "potion", "occult", "candle", "herbs", "spell", "mystical"],
    },
    {
        "seed_key": "barbiecore",
        "title": "Barbiecore",
        "positive": [
            "barbiecore outfit entirely in hot fuchsia pink, pink fur coat, magenta platform heels, oversized pink sunglasses, head-to-toe monochrome pink ensemble",
            "barbiecore dream house interior with hot pink walls, pink convertible car, neon pink kitchen, magenta furniture, everything saturated fuchsia",
            "intense hot pink, fuchsia, magenta, neon pink, glossy plastic textures, bold unapologetic maximalist pink, high-saturation photography",
            "pink roller skates, hot pink telephone, magenta lipstick tubes, shiny plastic pink surfaces, pink neon sign, bubblegum glossy textures",
            "barbiecore beauty with bold hot pink lip, dramatic pink eyeshadow, voluminous styled blonde hair, perfect plastic doll-like makeup, long pink nails",
        ],
        "negative": [
            "pink aesthetic with soft blush pastel tones, gentle pale pink, quiet delicate subtle femininity",
            "coquette with dainty ribbons, vintage lace, French romantic softness, and understated feminine charm",
        ],
        "tags": ["barbiecore", "fuchsia", "hot_pink", "magenta", "plastic", "neon_pink", "glossy", "maximalist", "doll", "bold"],
    },
    {
        "seed_key": "balletcore",
        "title": "Balletcore",
        "positive": [
            "balletcore outfit with pale pink satin leotard, tulle wrap skirt, ribbon-tied ballet pointe shoes, knit leg warmers, delicate wrap cardigan over shoulders",
            "ballet rehearsal studio with wooden barre along mirrored wall, warm natural light on polished wood floor, empty dance studio, satin shoes lined up neatly",
            "soft blush pink, nude, warm ivory, pale rose, satin sheen, graceful movement, warm studio golden light, disciplined elegance",
            "worn satin pointe shoes with frayed ribbons, pink rosin on wooden floor, tulle fabric layers, ballet barre polish, delicate ribbon lacing",
            "balletcore beauty with hair in tight low bun secured with pins, natural dewy skin, subtle pink cheeks, slicked-back polished elegance, long neck emphasis",
            "balletcore inspired by classical ballet, Degas dancer paintings, Black Swan, disciplined beauty through practice, backstage dance life",
        ],
        "negative": [
            "coquette with decorative bows, romantic flirtatious styling, French vanity tables, and playful feminine accessories",
            "clean girl with slicked-back casual bun, minimal gold jewelry, wellness skincare, and modern effortless everyday styling",
        ],
        "tags": ["balletcore", "tulle", "pointe", "leotard", "barre", "satin", "ballet", "dancer", "ribbon", "graceful"],
    },
    {
        "seed_key": "clean_girl",
        "title": "Clean Girl",
        "positive": [
            "clean girl outfit with matching neutral knit set, simple white tank top, tailored beige trousers, minimal gold hoop earrings, clean white sneakers",
            "clean girl bathroom with organized marble countertop, glass skincare bottles in neat row, white towels, bright natural light, minimal wellness space",
            "warm beige, soft brown, cream white, golden tan, natural light, fresh dewy glow, effortless simplicity, modern wellness warmth",
            "glass water bottle, small gold jewelry tray, clear skincare serums, slicked-back claw clip, minimal leather handbag, clean smooth surfaces",
            "clean girl beauty with dewy glass skin, concealer as base, clear lip gloss, brushed-up brows, slicked-back low bun, barely-there natural makeup",
            "clean girl aesthetic of That Girl morning routine, wellness culture, Pilates and matcha, effortless put-together simplicity, TikTok self-care",
        ],
        "negative": [
            "maximalist creative makeup with bold colorful eyeshadow, artistic face paint, dramatic lip colors, and experimental beauty",
            "grunge with messy unwashed hair, ripped flannel, smudged eyeliner, and deliberately unkempt anti-fashion",
        ],
        "tags": ["clean_girl", "dewy", "minimal", "wellness", "skincare", "neutral", "beige", "glass_skin", "slicked", "effortless"],
    },
    {
        "seed_key": "mob_wife",
        "title": "Mob Wife",
        "positive": [
            "mob wife outfit with oversized fur coat, fitted black dress underneath, chunky gold chain necklace, large gold hoop earrings, leopard print scarf, designer sunglasses",
            "dark wood Italian restaurant booth with red leather seats, espresso machine, gold-framed mirrors, wine glasses, moody warm interior lighting",
            "rich black, gold, leopard print, deep red wine, espresso brown, warm amber lighting, dramatic Italian glamour, unapologetic excess",
            "chunky gold rings on every finger, fur texture, leopard print fabric, red wine in crystal glass, gold lighter, oversized designer handbag",
            "mob wife beauty with voluminous blow-dried dark hair, dark espresso lip liner, dramatic winged eyeliner, long red nails, confident powerful expression",
            "mob wife aesthetic inspired by The Sopranos, Italian-American glamour, old-school loud luxury, gold chains and fur coats, powerful feminine excess",
        ],
        "negative": [
            "old money with quiet understated cashmere luxury, no visible jewelry excess, and deliberate tasteful restraint",
            "clean girl with minimal accessories, natural bare makeup, and effortless understated simplicity",
        ],
        "tags": ["mob_wife", "fur", "gold_chains", "leopard", "Italian", "glamour", "bold", "wine", "Sopranos", "luxury"],
    },
    {
        "seed_key": "boho",
        "title": "Boho",
        "positive": [
            "bohemian outfit with flowing printed maxi skirt, crochet halter top, suede fringe crossbody bag, layered turquoise and silver necklaces, ankle boots with embroidery",
            "boho living room with macrame wall hanging, floor cushions with kilim patterns, pampas grass in terracotta vase, woven jute rug, hanging plants everywhere",
            "warm terracotta, burnt orange, dusty mustard, sage green, cream, earthy warm tones, golden sunset light, free-spirited natural warmth",
            "dream catchers, woven baskets, macrame plant hangers, embroidered textile pillows, dried pampas grass, brass lanterns, wooden bead garland",
            "boho beauty with loose wavy natural hair, sun-bronzed skin, layered jewelry, minimal earthy makeup, head wrap or hair scarf, effortless free-spirited glow",
            "bohemian lifestyle of outdoor music festivals, artisan markets, handmade crafts, global textile patterns, free-spirited creative nomadic living",
        ],
        "negative": [
            "minimalist with stark bare spaces, monochrome palette, no decorative elements, and severe intentional emptiness",
            "preppy with crisp collared shirts, structured neat clothing, and conventional clean-cut polished styling",
        ],
        "tags": ["boho", "macrame", "fringe", "terracotta", "pampas", "crochet", "turquoise", "festival", "woven", "earthy"],
    },
    {
        "seed_key": "dark_romance",
        "title": "Dark Romance",
        "positive": [
            "dark romance outfit with black velvet corset bodice, deep burgundy flowing skirt, antique cameo choker, long black lace gloves, Victorian mourning jewelry",
            "dark romance bedroom with heavy velvet curtains, candlelit vanity mirror, deep red roses in black vase, four-poster bed with dark silk, rain on gothic windows",
            "deep black, wine burgundy, dark crimson red, aged gold, warm candlelight glow, passionate shadows, gothic romantic intimacy, Victorian longing",
            "red wax-sealed love letters, thorned roses, crystal wine glasses with dark wine, black lace fabric, antique gold locket, leather-bound poetry",
            "dark romance beauty with deep wine red lips, soft smoky eyes, loose dark curls falling over shoulders, pale luminous skin, dramatic yet soft",
            "dark romance inspired by Brontë sisters, Crimson Peak, gothic romance novels, passionate Victorian love stories, beauty in darkness and longing",
        ],
        "negative": [
            "goth with punk elements, industrial chains, heavy combat boots, urban nightclub aggression, and subcultural rebellion",
            "coquette with light pink bows, playful girlish flirtation, soft pastel palette, and innocent romantic sweetness",
        ],
        "tags": ["dark_romance", "velvet", "burgundy", "candlelit", "roses", "gothic", "lace", "Victorian", "passionate", "moody"],
    },
    {
        "seed_key": "normcore",
        "title": "Normcore",
        "positive": [
            "normcore outfit with plain white t-shirt, basic straight-leg blue jeans, unremarkable gray New Balance sneakers, no branding visible, intentionally ordinary",
            "mundane suburban background, grocery store parking lot, ordinary beige living room, generic office hallway, aggressively average everyday settings",
            "neutral gray, white, beige, medium blue denim, zero visual drama, flat even lighting, unremarkable composition, deliberate aesthetic plainness",
            "plain cotton fabric, basic denim, rubber sneaker soles, simple canvas tote, unbranded water bottle, fleece pullover, generic household items",
            "normcore philosophy of anti-fashion as fashion, Seinfeld wardrobe energy, deliberate rejection of trend-chasing, finding freedom in ordinary clothes",
        ],
        "negative": [
            "streetwear with bold graphic prints, limited-edition sneakers, visible logos, and urban hypebeast culture",
            "old money with fine cashmere, tailored wool, and quiet understated luxury through expensive plain fabrics",
        ],
        "tags": ["normcore", "plain", "ordinary", "basic", "denim", "unbranded", "suburban", "neutral", "anti_fashion", "simple"],
    },
    {
        "seed_key": "alt",
        "title": "Alt",
        "positive": [
            "alt style outfit with split-dyed hair half black half colored, oversized band tee tucked into plaid mini skirt, chunky platform boots, layered chain necklaces, ear piercings",
            "alt bedroom with band posters and tapestries on walls, string lights, vinyl records as decoration, thrift store finds displayed, eclectic mixed decor",
            "muted blacks and grays with pops of dyed hair color, warm bedroom lighting, slightly desaturated, curated edge meets comfort, TikTok alternative aesthetic",
            "stacked chunky silver rings, chain jewelry, vinyl record collection, black nail polish, thrifted graphic tees, sketchbook with doodles, band buttons",
            "alt beauty with sharp eyeliner wings, split-dyed or vividly colored hair, dark lip liner, curated piercings, edgy but wearable everyday alternative look",
            "modern alt culture on TikTok, mixing emo punk and grunge influences, thrift store curation, alternative music taste, casual everyday rebellion",
        ],
        "negative": [
            "clean girl with slicked-back natural hair, minimal jewelry, bare dewy makeup, and polished wellness simplicity",
            "preppy with polo shirts, bright cheerful colors, collared conventional wholesome grooming",
        ],
        "tags": ["alt", "split_dye", "platform", "chains", "piercings", "band_tee", "thrifted", "eyeliner", "edgy", "alternative"],
    },
    {
        "seed_key": "preppy",
        "title": "Preppy",
        "positive": [
            "preppy outfit with cable-knit sweater draped over shoulders, collared Oxford shirt, tennis skirt, penny loafers, pearl stud earrings, grosgrain ribbon headband",
            "ivy league campus quad with brick buildings, green lawn with students studying, tennis court, country club patio, New England autumn campus",
            "navy blue, kelly green, crisp white, Nantucket red, pastel yellow, bright clean colors, well-lit cheerful photography, wholesome polish",
            "argyle patterned sweater vest, madras plaid fabric, grosgrain ribbon bookmark, leather boat shoes, monogrammed notebook, field hockey stick",
            "preppy beauty with clean natural makeup, neat hair held by headband, subtle blush, clear complexion emphasis, wholesome well-groomed appearance",
            "preppy lifestyle inspired by Ivy League tradition, Ralph Lauren campaigns, sailing and tennis, Cape Cod summers, American East Coast establishment",
        ],
        "negative": [
            "streetwear with oversized hoodies, bold sneakers, urban hip-hop influence, and casual baggy silhouettes",
            "grunge with ripped flannel, dirty boots, messy unwashed hair, and deliberately disheveled anti-fashion",
        ],
        "tags": ["preppy", "argyle", "polo", "loafers", "ivy_league", "plaid", "headband", "tennis", "collared", "grosgrain"],
    },
    {
        "seed_key": "ethereal",
        "title": "Ethereal",
        "positive": [
            "ethereal outfit with flowing translucent white gown, sheer layered fabric blowing in wind, bare feet, minimal silver jewelry, otherworldly delicate silhouette",
            "misty lake shore at dawn with soft fog rolling over still water, pale light through dense forest, dreamy overgrown garden with morning dew",
            "pale silver, soft white, muted lavender, translucent ice blue, gentle overexposed backlighting, ethereal soft focus, transcendent fragile beauty",
            "sheer organza fabric floating in water, morning frost on petals, translucent butterfly wings, soft fog, refracted light through crystals, gossamer threads",
            "ethereal beauty with luminous pale skin, silvery highlight on cheekbones, soft flowing loose hair, barely-visible natural brow, otherworldly ghostly glow",
            "ethereal aesthetic inspired by Pre-Raphaelite Brotherhood paintings, Ophelia floating in water, Nordic folklore, celestial beings, transcendent beauty beyond human",
        ],
        "negative": [
            "angelcore with specific white wings, gold halos, cherubs, and explicitly divine Christian heavenly imagery",
            "dark romance with deep red and black, velvet corsets, candlelight passion, and gothic romantic intensity",
        ],
        "tags": ["ethereal", "translucent", "mist", "silver", "flowing", "gossamer", "otherworldly", "frost", "luminous", "Pre-Raphaelite"],
    },
]

# --------------- STEP 2-3: DB connection + existing canonicals ---------------

print(f"[2/12] Connecting to database...")

existing_canonicals = {}  # seed_key -> np.ndarray

if DATABASE_URL:
    import psycopg

    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT seed_key, seed_emb::text
                FROM verse_aesthetics_seed
                WHERE kind = 'canonical' AND is_active = true AND seed_emb IS NOT NULL
                  AND verse_type = 'aesthetics'
                ORDER BY created_at
            """)
            rows = cur.fetchall()
            for seed_key, emb_str in rows:
                # parse pgvector string '[0.1,0.2,...]'
                vals = [float(x) for x in emb_str.strip("[]").split(",")]
                vec = np.array(vals, dtype=np.float64)
                vec /= np.linalg.norm(vec) + 1e-12
                existing_canonicals[seed_key] = vec

    print(f"  Loaded {len(existing_canonicals)} existing canonicals: {list(existing_canonicals.keys())}")
    for k, v in existing_canonicals.items():
        assert v.shape == (EMBED_DIM,), f"Existing {k} has wrong dims: {v.shape}"
else:
    print("  No DATABASE_URL — skipping existing canonical load (dry-run)")

# --------------- STEP 5: Encode positive prompts ---------------

print(f"[5/12] Encoding {len(NEW_AESTHETICS)} new aesthetics ({sum(len(a['positive']) for a in NEW_AESTHETICS)} total prompts)...")

positive_centroids = {}  # seed_key -> np.ndarray

for i, aes in enumerate(NEW_AESTHETICS):
    key = aes["seed_key"]
    centroid = compute_centroid(aes["positive"])
    positive_centroids[key] = centroid
    if (i + 1) % 10 == 0:
        print(f"  Encoded {i + 1}/{len(NEW_AESTHETICS)}...")

print(f"  All positive centroids computed ({len(positive_centroids)} aesthetics)")

# --------------- STEP 6: Pairwise similarity matrix (all 40) ---------------

print("[6/12] Computing pairwise cosine similarity matrix...")

all_keys = list(existing_canonicals.keys()) + list(positive_centroids.keys())
all_vecs = {}
all_vecs.update(existing_canonicals)
all_vecs.update(positive_centroids)

n = len(all_keys)
sim_matrix = np.zeros((n, n))
for i in range(n):
    for j in range(n):
        sim_matrix[i, j] = cosine_sim(all_vecs[all_keys[i]], all_vecs[all_keys[j]])

print(f"  {n}x{n} matrix computed")

# --------------- STEP 7: Identify confusion pairs ---------------

print("[7/12] Identifying confusion pairs (similarity > 0.45)...")

CONFUSION_THRESH = 0.45
confusion_pairs = []
new_key_set = set(positive_centroids.keys())

for i in range(n):
    for j in range(i + 1, n):
        if sim_matrix[i, j] > CONFUSION_THRESH:
            confusion_pairs.append((all_keys[i], all_keys[j], sim_matrix[i, j]))

confusion_pairs.sort(key=lambda x: -x[2])

# keys that need negative correction (only new aesthetics in confusion pairs)
needs_correction = set()
for a, b, s in confusion_pairs:
    if a in new_key_set:
        needs_correction.add(a)
    if b in new_key_set:
        needs_correction.add(b)

print(f"  Found {len(confusion_pairs)} confusion pairs")
for a, b, s in confusion_pairs:
    print(f"    {a} <-> {b}: {s:.4f}")
print(f"  {len(needs_correction)} new aesthetics need negative correction")

# --------------- STEP 8: Apply conditional negative correction ---------------

print("[8/12] Applying conditional negative correction...")

NEG_WEIGHT = 0.3
corrected_centroids = dict(positive_centroids)  # copy
aes_by_key = {a["seed_key"]: a for a in NEW_AESTHETICS}

corrections_applied = {}
for key in needs_correction:
    aes = aes_by_key[key]
    neg_prompts = aes.get("negative", [])
    if not neg_prompts:
        continue

    neg_centroid = compute_centroid(neg_prompts)
    pos = positive_centroids[key]
    corrected = pos - NEG_WEIGHT * neg_centroid
    corrected /= np.linalg.norm(corrected) + 1e-12
    corrected_centroids[key] = corrected
    corrections_applied[key] = {
        "before_sim_max": None,  # filled in recompute
        "after_sim_max": None,
        "neg_weight": NEG_WEIGHT,
    }

print(f"  Applied negative correction to {len(corrections_applied)} aesthetics")

# --------------- STEP 9: Recompute and escalate ---------------

print("[9/12] Recomputing pairwise matrix with corrections...")

all_vecs_corrected = {}
all_vecs_corrected.update(existing_canonicals)
all_vecs_corrected.update(corrected_centroids)

sim_matrix_corrected = np.zeros((n, n))
for i in range(n):
    for j in range(n):
        sim_matrix_corrected[i, j] = cosine_sim(
            all_vecs_corrected[all_keys[i]], all_vecs_corrected[all_keys[j]]
        )

# check if any pair still > 0.55 — escalate to 0.4 weight
ESCALATE_THRESH = 0.55
escalated = []
for a, b, orig_sim in confusion_pairs:
    i = all_keys.index(a)
    j = all_keys.index(b)
    new_sim = sim_matrix_corrected[i, j]
    if new_sim > ESCALATE_THRESH:
        # try 0.4 weight for both aesthetics in the pair
        for key in [a, b]:
            if key not in new_key_set:
                continue
            aes = aes_by_key.get(key)
            if not aes or not aes.get("negative"):
                continue
            neg_centroid = compute_centroid(aes["negative"])
            pos = positive_centroids[key]
            corrected = pos - 0.4 * neg_centroid
            corrected /= np.linalg.norm(corrected) + 1e-12
            corrected_centroids[key] = corrected
            all_vecs_corrected[key] = corrected
            if key in corrections_applied:
                corrections_applied[key]["neg_weight"] = 0.4
        escalated.append((a, b, orig_sim, new_sim))

# final recompute after escalation
if escalated:
    for i in range(n):
        for j in range(n):
            sim_matrix_corrected[i, j] = cosine_sim(
                all_vecs_corrected[all_keys[i]], all_vecs_corrected[all_keys[j]]
            )

# fill before/after data for corrections
for key in corrections_applied:
    i = all_keys.index(key)
    before_sims = [sim_matrix[i, j] for j in range(n) if j != i]
    after_sims = [sim_matrix_corrected[i, j] for j in range(n) if j != i]
    corrections_applied[key]["before_sim_max"] = max(before_sims)
    corrections_applied[key]["after_sim_max"] = max(after_sims)

print(f"  Escalated {len(escalated)} pairs to 0.4 weight")

# --------------- STEP 10: Validation report ---------------

print("[10/12] Generating validation report...")

report_lines = []
report_lines.append("=" * 72)
report_lines.append("WAVE 1 CANONICAL EXPANSION — VALIDATION REPORT")
report_lines.append(f"Generated: {datetime.datetime.utcnow().isoformat()}Z")
report_lines.append(f"Total canonicals: {n} ({len(existing_canonicals)} existing + {len(NEW_AESTHETICS)} new)")
report_lines.append("=" * 72)
report_lines.append("")

# all pairs sorted by similarity
report_lines.append("PAIRWISE SIMILARITY (descending):")
report_lines.append("-" * 50)
all_pairs = []
for i in range(n):
    for j in range(i + 1, n):
        all_pairs.append((all_keys[i], all_keys[j], sim_matrix_corrected[i, j]))
all_pairs.sort(key=lambda x: -x[2])

warnings_055 = 0
warnings_070 = 0
for a, b, s in all_pairs:
    flag = ""
    if s > 0.70:
        flag = " *** CRITICAL ***"
        warnings_070 += 1
    elif s > 0.55:
        flag = " ** WARNING **"
        warnings_055 += 1
    report_lines.append(f"  {a:20s} <-> {b:20s}: {s:.4f}{flag}")

report_lines.append("")
report_lines.append(f"Pairs > 0.55 (WARNING): {warnings_055}")
report_lines.append(f"Pairs > 0.70 (CRITICAL): {warnings_070}")
report_lines.append("")

# before/after for corrected
if corrections_applied:
    report_lines.append("NEGATIVE CORRECTION APPLIED:")
    report_lines.append("-" * 50)
    for key, info in sorted(corrections_applied.items()):
        report_lines.append(
            f"  {key:20s}: weight={info['neg_weight']:.1f}  "
            f"max_sim_before={info['before_sim_max']:.4f}  "
            f"max_sim_after={info['after_sim_max']:.4f}"
        )
    report_lines.append("")

# escalated pairs
if escalated:
    report_lines.append("ESCALATED PAIRS (weight increased to 0.4):")
    report_lines.append("-" * 50)
    for a, b, orig, after_first in escalated:
        i = all_keys.index(a)
        j = all_keys.index(b)
        final = sim_matrix_corrected[i, j]
        report_lines.append(f"  {a} <-> {b}: {orig:.4f} -> {after_first:.4f} -> {final:.4f}")
    report_lines.append("")

report_text = "\n".join(report_lines)
print(report_text)

# save report to file
report_dir = Path(ARGS.report_dir) if ARGS.report_dir else Path(__file__).resolve().parent.parent / "docs" / "reports"
report_dir.mkdir(parents=True, exist_ok=True)
report_path = report_dir / f"wave1-expansion-validation-{datetime.date.today()}.txt"
report_path.write_text(report_text, encoding="utf-8")
print(f"\n  Report saved to {report_path}")

# --------------- STEP 11: Insert into database ---------------

if ARGS.dry_run:
    print("\n[11/12] DRY RUN — skipping DB insertion")
    print("[12/12] DRY RUN — skipping keyword generation in DB")
    print("\nDone (dry run). Review the report above.")
    sys.exit(0)

print("\n[11/12] Inserting 34 new provisional canonicals into verse_aesthetics_seed...")

INSERT_SQL = """
INSERT INTO verse_aesthetics_seed (
    id, verse_type, seed_key, kind, title, subtitle, seed_text,
    seed_tags, image_url, sample_post_id,
    seed_vec, seed_emb,
    n_posts, is_active, meta, created_at, updated_at
) VALUES (
    %s, 'aesthetics', %s, 'canonical', %s, NULL, NULL,
    %s, NULL, NULL,
    %s, %s::vector(512),
    0, true, %s, NOW(), NOW()
)
ON CONFLICT (verse_type, seed_key) DO UPDATE SET
    title = EXCLUDED.title,
    seed_tags = EXCLUDED.seed_tags,
    seed_vec = EXCLUDED.seed_vec,
    seed_emb = EXCLUDED.seed_emb,
    meta = EXCLUDED.meta,
    updated_at = NOW()
"""

with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
    with conn.cursor() as cur:
        # check for unique constraint existence
        cur.execute("""
            SELECT 1 FROM pg_constraint
            WHERE conname LIKE '%verse_aesthetics_seed%'
              AND contype = 'u'
        """)
        has_unique = cur.fetchone() is not None

        if not has_unique:
            # create unique constraint for upsert
            print("  Creating unique constraint on (verse_type, seed_key)...")
            cur.execute("""
                ALTER TABLE verse_aesthetics_seed
                ADD CONSTRAINT verse_aesthetics_seed_verse_type_seed_key_key
                UNIQUE (verse_type, seed_key)
            """)

        inserted = 0
        for aes in NEW_AESTHETICS:
            key = aes["seed_key"]
            vec = corrected_centroids[key]
            emb_literal = vec_to_pg_literal(vec)

            # seed_vec: one-hot for this aesthetic
            seed_vec = {key: 1.0}

            meta = {
                "status": "provisional",
                "method": "text-centroid",
                "wave": "wave1",
                "model": f"{EMBED_MODEL}/{EMBED_PRETRAINED}",
                "n_positive_prompts": len(aes["positive"]),
                "n_negative_prompts": len(aes.get("negative", [])),
                "neg_correction_applied": key in corrections_applied,
                "neg_weight": corrections_applied.get(key, {}).get("neg_weight", 0),
                "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
            }

            row_id = str(uuid.uuid4())
            cur.execute(INSERT_SQL, (
                row_id,
                key,
                aes["title"],
                aes["tags"],
                json.dumps(seed_vec),
                emb_literal,
                json.dumps(meta),
            ))
            inserted += 1

        conn.commit()
        print(f"  Inserted/updated {inserted} rows")

# --------------- STEP 12: Store similarity snapshot ---------------

print("[12/12] Storing similarity snapshot in verse_canonical_similarity_snapshots...")

snapshot_data = {
    "keys": all_keys,
    "matrix": [[round(float(sim_matrix_corrected[i, j]), 6) for j in range(n)] for i in range(n)],
}

warning_texts = []
for a, b, s in all_pairs:
    if s > 0.55:
        warning_texts.append(f"{a} <-> {b}: {s:.4f}")

with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        # create snapshot table if not exists
        cur.execute("""
            CREATE TABLE IF NOT EXISTS verse_canonical_similarity_snapshots (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                wave_version TEXT NOT NULL,
                total_canonicals INTEGER,
                pairs_above_055 INTEGER,
                pairs_above_070 INTEGER,
                full_matrix JSONB,
                warnings TEXT[]
            )
        """)

        cur.execute("""
            INSERT INTO verse_canonical_similarity_snapshots (
                wave_version, total_canonicals, pairs_above_055,
                pairs_above_070, full_matrix, warnings
            ) VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            "wave1",
            n,
            warnings_055,
            warnings_070,
            json.dumps(snapshot_data),
            warning_texts if warning_texts else None,
        ))

# final verification
with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        cur.execute("""
            SELECT COUNT(*) FROM verse_aesthetics_seed
            WHERE kind = 'canonical' AND is_active = true AND verse_type = 'aesthetics'
        """)
        total = cur.fetchone()[0]
        print(f"\n  Total active canonicals in DB: {total}")
        assert total == 40, f"Expected 40, got {total}!"

print("\nWave 1 expansion complete.")
print(f"  - {len(NEW_AESTHETICS)} provisional canonicals inserted")
print(f"  - {len(corrections_applied)} had negative correction applied")
print(f"  - {warnings_055} pairs above 0.55 (WARNING)")
print(f"  - {warnings_070} pairs above 0.70 (CRITICAL)")
print(f"  - Report: {report_path}")
