import images1 from "./src/assets/grunge.jpg";
import images2 from "./src/assets/tech.jpg";
import images3 from "./src/assets/anime.jpg";
import animeGif from "./src/assets/anime2.gif";
import grungeGif from "./src/assets/grunge2.gif"
import techGif  from "./src/assets/tech.gif";

export const getVersePreviews = (user) => [
    {
       verseId: 1,
       image: images1,
       title: "Grunge Verse",
       name: "grunge",
       searchName: "grunge verse",
       backGroundSearch: grungeGif,
       description: "a raw, rebellious space where gritty aesthetics, angst-filled vibes, and unapologetic self-expression collide. Its messy, moody, and real — just like grunge itself.",
       user: {id: user.id, username: user.username, pfp: user.pfp, banner: user.banner, bio: user.bio}
    },
    {
       verseId: 2,
       image: images2,
       title: "Tech Verse",
       name: "tech",
       searchName: "tech verse",
       backGroundSearch: techGif,
       description: "a sleek, cutting-edge space where innovation, curiosity, and futuristic ideas thrive. Its all about gadgets, code, and pushing the boundaries of whats possible.",
       user: {id: user.id, username: user.username, pfp: user.profile_picture, banner: user.banner, bio: user.bio}
    },
    {
       verseId: 3,
       image: images3,
       title: "Anime Verse",
       name: "anime",
       searchName: "anime verse",
       backGroundSearch: animeGif,
       description: "Step into the dark and thrilling world of Jujutsu Kaisen — where cursed energy, fierce sorcerers, and sinister spirits collide. Join the fight against the unknown in this gritty, stylish verse inspired by one of animes most explosive series.",
       user: {id: user.id, username: user.username, pfp: user.profile_picture, banner: user.banner, bio: user.bio}
    },
    {
       verseId: 4,
       image: images3,
       title: "car Verse",
       name: "car",
       searchName: "car verse",
       backGroundSearch: animeGif,
       description: "Step into the dark and thrilling world of Jujutsu Kaisen — where cursed energy, fierce sorcerers, and sinister spirits collide. Join the fight against the unknown in this gritty, stylish verse inspired by one of animes most explosive series.",
       user: {id: user.id, username: user.username, pfp: user.profile_picture, banner: user.banner, bio: user.bio}
    }

    
];

