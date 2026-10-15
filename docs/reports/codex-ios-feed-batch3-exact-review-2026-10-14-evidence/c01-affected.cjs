async page => { await (async page => {
await page.route('**/*', route => {
 const u=new URL(route.request().url());
 if(u.origin==='http://127.0.0.1:4187'&&!/^\/(rora|api|verses|uploads|media|health)(\/|$)/.test(u.pathname))return route.continue();
 if(u.protocol==='data:')return route.continue();
 return route.abort('blockedbyclient');
});
await page.routeWebSocket('**/*',ws=>ws.close());

const DESKTOP_VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
  { width: 3840, height: 2160 }
];
function svgDataUri(background, accent, label) {
  const safeLabel = String(label || "").slice(0, 20);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stop-color="${background}" />
          <stop offset="100%" stop-color="${accent}" />
        </linearGradient>
      </defs>
      <rect width="900" height="1100" fill="url(#g)" />
      <circle cx="220" cy="220" r="120" fill="rgba(255,255,255,0.08)" />
      <circle cx="690" cy="320" r="180" fill="rgba(255,255,255,0.08)" />
      <rect x="110" y="760" width="680" height="140" rx="28" fill="rgba(0,0,0,0.18)" />
      <text x="450" y="845" text-anchor="middle" fill="#ffffff" font-size="92" font-family="Arial">${safeLabel}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function buildFeedPacket(packetId, {
  authorUserId,
  authorUsername,
  authorLabel,
  verseKey,
  verseName,
  createdAt,
  text,
  mediaItems,
  likeCount,
  commentCount,
  shareCount,
  saved = false
}) {
  return {
    packetId,
    packetType: "media",
    renderVariant: "media_tile",
    nav: {
      verseKey
    },
    verse: {
      verseKey,
      verseName
    },
    meta: {
      createdAt,
      authorUserId,
      isSaved: saved
    },
    content: {
      contentId: `content-${packetId}`,
      contentType: "post",
      authorUsername,
      authorPfp: svgDataUri("#1e0e2f", "#f64492", authorLabel)
    },
    payload: {
      text,
      stats: {
        likeCount,
        commentCount,
        shareCount
      },
      mediaPresentation: {
        contentKind: mediaItems.length > 1 ? "slideshow" : "image",
        mediaItems: mediaItems.map((url, index) => ({
          url,
          kind: "image",
          width: 900,
          height: 1100,
          alt: `${text} ${index + 1}`
        }))
      },
      actions: [
        { key: "like", endpoint: `/rora/main/feed/posts/${packetId}/like`, active: false },
        { key: "comment", endpoint: `/rora/main/feed/posts/${packetId}/interaction` },
        { key: "save", active: saved, label: saved ? "Unsave" : "Save" },
        { key: "share", endpoint: "/rora/main/feed/share" },
        { key: "enter_verse", endpoint: `/verse/${encodeURIComponent(verseKey)}` }
      ]
    }
  };
}
const DEFAULT_JOINED_FEED_PAGES = [
  [
    buildFeedPacket(101, {
      authorUserId: 1001,
      authorUsername: "rora",
      authorLabel: "R",
      verseKey: "aesthetics",
      verseName: "Aesthetic Verse",
      createdAt: "2026-03-12T09:26:00.000Z",
      text: "First rora post \u2728",
      mediaItems: [svgDataUri("#220214", "#ff2a8f", "Feed 1")],
      likeCount: 2,
      commentCount: 0,
      shareCount: 0
    }),
    buildFeedPacket(102, {
      authorUserId: 1002,
      authorUsername: "iamnaym0ri",
      authorLabel: "M",
      verseKey: "aesthetics",
      verseName: "Aesthetic Verse",
      createdAt: "2026-02-23T02:40:00.000Z",
      text: "Pretty sweetttt",
      mediaItems: [
        svgDataUri("#40271f", "#130509", "Feed 2A"),
        svgDataUri("#5c4336", "#17070d", "Feed 2B"),
        svgDataUri("#2f1f23", "#090407", "Feed 2C")
      ],
      likeCount: 3,
      commentCount: 0,
      shareCount: 0,
      saved: true
    }),
    buildFeedPacket(103, {
      authorUserId: 1003,
      authorUsername: "mrji",
      authorLabel: "J",
      verseKey: "aesthetics",
      verseName: "Aesthetic Verse",
      createdAt: "2026-02-08T10:10:00.000Z",
      text: "moodboard drop",
      mediaItems: [svgDataUri("#171425", "#f0a7ff", "Feed 3")],
      likeCount: 1,
      commentCount: 1,
      shareCount: 0
    }),
    buildFeedPacket(104, {
      authorUserId: 1004,
      authorUsername: "kitten",
      authorLabel: "K",
      verseKey: "anime",
      verseName: "Anime Verse",
      createdAt: "2026-01-28T05:04:00.000Z",
      text: "pink panel study",
      mediaItems: [svgDataUri("#1d031d", "#ff6ca9", "Feed 4")],
      likeCount: 7,
      commentCount: 3,
      shareCount: 1
    }),
    buildFeedPacket(105, {
      authorUserId: 1005,
      authorUsername: "nox",
      authorLabel: "N",
      verseKey: "tech",
      verseName: "Tech Verse",
      createdAt: "2026-01-19T08:15:00.000Z",
      text: "late-night rig glow",
      mediaItems: [svgDataUri("#07131f", "#2b7bff", "Feed 5")],
      likeCount: 9,
      commentCount: 2,
      shareCount: 2
    }),
    buildFeedPacket(106, {
      authorUserId: 1006,
      authorUsername: "sable",
      authorLabel: "S",
      verseKey: "car",
      verseName: "Car Verse",
      createdAt: "2026-01-11T00:40:00.000Z",
      text: "garage polish pass",
      mediaItems: [svgDataUri("#110a08", "#ff8c5a", "Feed 6")],
      likeCount: 4,
      commentCount: 1,
      shareCount: 0
    })
  ],
  [
    buildFeedPacket(107, {
      authorUserId: 1007,
      authorUsername: "violet",
      authorLabel: "V",
      verseKey: "aesthetics",
      verseName: "Aesthetic Verse",
      createdAt: "2025-12-22T11:15:00.000Z",
      text: "lace texture notes",
      mediaItems: [svgDataUri("#25101f", "#e2b0ff", "Feed 7")],
      likeCount: 6,
      commentCount: 1,
      shareCount: 0
    }),
    buildFeedPacket(108, {
      authorUserId: 1008,
      authorUsername: "pixelghost",
      authorLabel: "P",
      verseKey: "anime",
      verseName: "Anime Verse",
      createdAt: "2025-12-08T04:25:00.000Z",
      text: "panel pacing practice",
      mediaItems: [svgDataUri("#161122", "#9f8cff", "Feed 8")],
      likeCount: 12,
      commentCount: 4,
      shareCount: 1
    }),
    buildFeedPacket(109, {
      authorUserId: 1009,
      authorUsername: "chromerun",
      authorLabel: "C",
      verseKey: "car",
      verseName: "Car Verse",
      createdAt: "2025-11-26T07:55:00.000Z",
      text: "midnight lane lines",
      mediaItems: [svgDataUri("#17100f", "#f8c86a", "Feed 9")],
      likeCount: 8,
      commentCount: 2,
      shareCount: 1
    }),
    buildFeedPacket(110, {
      authorUserId: 1010,
      authorUsername: "modemoon",
      authorLabel: "O",
      verseKey: "tech",
      verseName: "Tech Verse",
      createdAt: "2025-11-03T01:10:00.000Z",
      text: "interface reference pull",
      mediaItems: [svgDataUri("#05111d", "#47d1ff", "Feed 10")],
      likeCount: 5,
      commentCount: 0,
      shareCount: 0
    })
  ]
];
const DEFAULT_FRIENDS_CORNER = [
  {
    userId: 2001,
    username: "titsikisimps4y0u",
    displayName: "titsikisimps4y0u",
    profilePicture: svgDataUri("#0d1230", "#f53b95", "F1"),
    presenceStatus: "active",
    unseenCount: 0,
    hasPosted: true,
    latestActivity: {
      postId: 701,
      createdAt: "2026-03-13T00:54:00.000Z",
      text: "Shared media on Main."
    }
  },
  {
    userId: 2002,
    username: "leahspikes",
    displayName: "leah spikes",
    profilePicture: svgDataUri("#111018", "#d6d6df", "F2"),
    presenceStatus: "idle",
    unseenCount: 2,
    hasPosted: true,
    latestActivity: {
      postId: 702,
      createdAt: "2026-03-12T18:10:00.000Z",
      text: "voice notes tonight?"
    }
  },
  {
    userId: 2003,
    username: "stargirl",
    displayName: "stargirl",
    profilePicture: svgDataUri("#180f1d", "#f9ddff", "F3"),
    presenceStatus: "inactive",
    unseenCount: 0,
    hasPosted: false,
    latestActivity: null
  }
];
const DEFAULT_FRIEND_POSTS = {
  "2001": [
    {
      postId: 701,
      contentKind: "post",
      text: "Shared media on Main.",
      createdAt: "2026-03-13T00:54:00.000Z",
      mediaUrl: svgDataUri("#12061b", "#3d7bff", "Friend A"),
      likeCount: 2,
      commentCount: 2
    }
  ],
  "2002": [
    {
      postId: 702,
      contentKind: "post",
      text: "voice notes tonight?",
      createdAt: "2026-03-12T18:10:00.000Z",
      mediaUrl: svgDataUri("#181012", "#ef8eb8", "Friend B"),
      likeCount: 1,
      commentCount: 0
    }
  ]
};
const DEFAULT_PINNED_WORKBENCH = {
  joined: [
    { verseType: "aesthetics", title: "Aesthetics Verse" },
    { verseType: "anime", title: "Anime Verse" },
    { verseType: "car", title: "Car Verse" }
  ],
  defaultVerse: "aesthetics",
  pinned: ["aesthetics", "anime", "car"],
  favourites: ["aesthetics"]
};
const DEFAULT_OVERVIEW_COCKPIT = {
  visible: [
    {
      id: 9101,
      verseKey: "aesthetics",
      verseName: "Aesthetics Verse",
      isDefault: true,
      isPinned: true,
      state: "active",
      profileData: {
        username: "missMakim4",
        displayName: "missMakim4",
        bio: "Moodboards, references, and visual studies.",
        profile_picture: svgDataUri("#120b16", "#f5d8ff", "OV1"),
        banner: svgDataUri("#100910", "#6f617a", "Aesthetics")
      },
      socialCounts: {
        followers: 2,
        following: 2
      }
    },
    {
      id: 9102,
      verseKey: "anime",
      verseName: "Anime Verse",
      isPinned: true,
      state: "active",
      profileData: {
        username: "missMakim4",
        displayName: "missMakim4",
        bio: "Episode notes and scene studies.",
        profile_picture: svgDataUri("#120b16", "#f5d8ff", "OV2"),
        banner: svgDataUri("#101424", "#ff77c4", "Anime")
      },
      panels: [
        { panelKey: "activity", label: "Activity", icon: "Bell", dataSourceKey: "verse.activity.recent", capability: "full" }
      ],
      socialCounts: {
        followers: 3,
        following: 2
      }
    },
    {
      id: 9103,
      verseKey: "car",
      verseName: "Car Verse",
      state: "active",
      profileData: {
        username: "missMakim4",
        displayName: "missMakim4",
        bio: "Night drives and clean fitment references.",
        profile_picture: svgDataUri("#120b16", "#f5d8ff", "OV3"),
        banner: svgDataUri("#15100d", "#7d1b1b", "Car")
      },
      panels: [
        { panelKey: "activity", label: "Activity", icon: "Bell", dataSourceKey: "verse.activity.recent", capability: "full" }
      ],
      socialCounts: {
        followers: 1,
        following: 1
      }
    },
    {
      id: 9104,
      verseKey: "tech",
      verseName: "Tech Verse",
      state: "active",
      profileData: {
        username: "missMakim4",
        displayName: "missMakim4",
        bio: "Build logs and shipping notes.",
        profile_picture: svgDataUri("#120b16", "#f5d8ff", "OV4"),
        banner: svgDataUri("#081019", "#2d7cff", "Tech")
      },
      panels: [
        { panelKey: "activity", label: "Activity", icon: "Bell", dataSourceKey: "verse.activity.recent", capability: "full" }
      ],
      socialCounts: {
        followers: 4,
        following: 3
      }
    }
  ],
  overflow: [],
  deactivated: []
};
const DEFAULT_OVERVIEW_PROFILES = Object.fromEntries(
  DEFAULT_OVERVIEW_COCKPIT.visible.map((row) => [
    String(row.id),
    {
      profileData: row.profileData,
      socialCounts: row.socialCounts
    }
  ])
);
const DEFAULT_OVERVIEW_CONTENT = {
  "9101": {
    posts: {
      items: [
        { id: "a-post-1", text: "Reference stack", createdAt: "2026-03-13T10:00:00.000Z", mediaUrl: svgDataUri("#1b0716", "#ff87b9", "A1") },
        { id: "a-post-2", text: "Palette pull", createdAt: "2026-03-12T08:00:00.000Z", mediaUrl: svgDataUri("#180914", "#f5d8ff", "A2") }
      ],
      hasMore: false,
      capability: "full"
    },
    boards: {
      items: [
        { id: "board-1", name: "Soft chaos", displayImageUrl: svgDataUri("#160812", "#fcb4d7", "B1") },
        { id: "board-2", name: "Night notes", displayImageUrl: svgDataUri("#0f0a13", "#9e85ff", "B2") },
        { id: "board-3", name: "Texture pull", displayImageUrl: svgDataUri("#120f1a", "#c6b2ff", "B3") }
      ],
      hasMore: false,
      capability: "full"
    },
    activity: {
      items: [
        { id: "a-activity-1", title: "Board liked", body: "Someone saved Soft chaos.", createdAt: "2026-03-13T12:00:00.000Z", is_read: false }
      ],
      hasMore: false,
      capability: "full"
    }
  },
  "9102": {
    posts: {
      items: [
        { id: "anime-post-1", text: "Episode breakdown", createdAt: "2026-03-11T10:00:00.000Z", mediaUrl: svgDataUri("#0d1120", "#ff9fd7", "AN") }
      ],
      hasMore: false,
      capability: "full"
    },
    activity: {
      items: [
        { id: "anime-activity-1", title: "Reply from mangaorbit", body: "scene pacing notes", createdAt: "2026-03-10T10:00:00.000Z", is_read: false }
      ],
      hasMore: false,
      capability: "full"
    }
  },
  "9103": {
    posts: {
      items: [
        { id: "car-post-1", text: "Late-night lane", createdAt: "2026-03-10T09:00:00.000Z", mediaUrl: svgDataUri("#15110f", "#f58c5a", "CR") }
      ],
      hasMore: false,
      capability: "full"
    },
    activity: {
      items: [],
      hasMore: false,
      capability: "partial"
    }
  },
  "9104": {
    posts: {
      items: [
        { id: "tech-post-1", text: "Ship notes", createdAt: "2026-03-09T07:00:00.000Z", mediaUrl: svgDataUri("#06111b", "#5fb8ff", "TC") }
      ],
      hasMore: false,
      capability: "full"
    },
    activity: {
      items: [],
      hasMore: false,
      capability: "partial"
    }
  }
};
const DEFAULT_OVERVIEW_PANEL_DATA = {
  "anime:activity": { panelKey: "activity", dataSourceKey: "verse.activity.recent", loaded: true, capability: "full", data: [] },
  "car:activity": { panelKey: "activity", dataSourceKey: "verse.activity.recent", loaded: true, capability: "partial", data: [] },
  "tech:activity": { panelKey: "activity", dataSourceKey: "verse.activity.recent", loaded: true, capability: "partial", data: [] }
};
const DEFAULT_MESSAGE_CONTACTS = [
  {
    id: 2002,
    username: "leahspikes",
    name: "leah spikes",
    profilePicture: svgDataUri("#111018", "#d6d6df", "L")
  },
  {
    id: 2001,
    username: "titsikisimps4y0u",
    name: "titsikisimps4y0u",
    profilePicture: svgDataUri("#0d1230", "#f53b95", "T")
  },
  {
    id: 2011,
    username: "mangaorbit",
    name: "manga orbit",
    profilePicture: svgDataUri("#110d1a", "#ffd46a", "M")
  }
];
const DEFAULT_MESSAGE_THREADS = [
  {
    id: "thread-main-1",
    counterpart: {
      id: 2002,
      username: "leahspikes",
      name: "leah spikes",
      profilePicture: svgDataUri("#111018", "#d6d6df", "L")
    },
    unreadCount: 0,
    lastMessage: {
      id: "thread-main-1-msg-2",
      senderId: 2002,
      body: "Aint no waay",
      createdAt: "2026-03-10T08:27:00.000Z"
    },
    updatedAt: "2026-03-10T08:27:00.000Z"
  },
  {
    id: "thread-main-2",
    counterpart: {
      id: 2001,
      username: "titsikisimps4y0u",
      name: "titsikisimps4y0u",
      profilePicture: svgDataUri("#0d1230", "#f53b95", "T")
    },
    unreadCount: 2,
    lastMessage: {
      id: "thread-main-2-msg-2",
      senderId: 2001,
      body: "pull up to aesthetics later",
      createdAt: "2026-03-12T19:02:00.000Z"
    },
    updatedAt: "2026-03-12T19:02:00.000Z"
  },
  {
    id: "thread-main-3",
    counterpart: {
      id: 2011,
      username: "mangaorbit",
      name: "manga orbit",
      profilePicture: svgDataUri("#110d1a", "#ffd46a", "M")
    },
    unreadCount: 0,
    lastMessage: {
      id: "thread-main-3-msg-1",
      senderId: 2011,
      body: "panel refs loaded",
      createdAt: "2026-03-09T05:16:00.000Z"
    },
    updatedAt: "2026-03-09T05:16:00.000Z"
  }
];
const DEFAULT_MESSAGE_THREAD_ROWS = {
  "thread-main-1": {
    messages: [
      {
        id: "thread-main-1-msg-1",
        threadId: "thread-main-1",
        senderId: 1001,
        body: "hii",
        attachments: [],
        createdAt: "2026-03-06T18:53:00.000Z"
      },
      {
        id: "thread-main-1-msg-2",
        threadId: "thread-main-1",
        senderId: 2002,
        body: "Aint no waay",
        attachments: [
          {
            url: svgDataUri("#0d0f14", "#e7e7f1", "DM"),
            type: "image/png",
            name: "leah-drop.png"
          }
        ],
        createdAt: "2026-03-10T08:27:00.000Z"
      }
    ],
    pagination: { hasMore: false, nextBefore: null, nextSince: "2026-03-10T08:27:00.000Z|thread-main-1-msg-2", limit: 40 }
  },
  "thread-main-2": {
    messages: [
      {
        id: "thread-main-2-msg-1",
        threadId: "thread-main-2",
        senderId: 1001,
        body: "you free tonight?",
        attachments: [],
        createdAt: "2026-03-12T18:44:00.000Z"
      },
      {
        id: "thread-main-2-msg-2",
        threadId: "thread-main-2",
        senderId: 2001,
        body: "pull up to aesthetics later",
        attachments: [],
        createdAt: "2026-03-12T19:02:00.000Z"
      }
    ],
    pagination: { hasMore: false, nextBefore: null, nextSince: "2026-03-12T19:02:00.000Z|thread-main-2-msg-2", limit: 40 }
  },
  "thread-main-3": {
    messages: [
      {
        id: "thread-main-3-msg-1",
        threadId: "thread-main-3",
        senderId: 2011,
        body: "panel refs loaded",
        attachments: [],
        createdAt: "2026-03-09T05:16:00.000Z"
      }
    ],
    pagination: { hasMore: false, nextBefore: null, nextSince: "2026-03-09T05:16:00.000Z|thread-main-3-msg-1", limit: 40 }
  }
};
const DEFAULT_LOOK_INTO_SUMMARIES = [
  {
    verseKey: "aesthetics",
    verseName: "Aesthetic Verse",
    unreadCount: 1,
    threads: [
      {
        threadId: "look-aesthetic-1",
        title: "Late night boards",
        isGroup: false,
        otherParties: [
          {
            subaccountId: 9101,
            displayName: "titsikisimps4y0u",
            username: "titsikisimps4y0u",
            pfp: svgDataUri("#0d1230", "#f53b95", "T")
          }
        ],
        unreadCount: 1,
        lastMessagePreview: "Shared media on Main.",
        lastMessageAt: "2026-03-13T00:54:00.000Z",
        capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true }
      },
      {
        threadId: "look-aesthetic-2",
        title: "Velvet studies",
        isGroup: false,
        otherParties: [
          {
            subaccountId: 9102,
            displayName: "leah spikes",
            username: "leahspikes",
            pfp: svgDataUri("#111018", "#d6d6df", "L")
          }
        ],
        unreadCount: 0,
        lastMessagePreview: "moodboard updated",
        lastMessageAt: "2026-03-11T21:14:00.000Z",
        capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true }
      }
    ]
  },
  {
    verseKey: "anime",
    verseName: "Anime Verse",
    unreadCount: 0,
    threads: [
      {
        threadId: "look-anime-1",
        title: "Panel pacing",
        isGroup: false,
        otherParties: [
          {
            subaccountId: 9201,
            displayName: "manga orbit",
            username: "mangaorbit",
            pfp: svgDataUri("#110d1a", "#ffd46a", "M")
          }
        ],
        unreadCount: 0,
        lastMessagePreview: "new chapter references",
        lastMessageAt: "2026-03-09T05:16:00.000Z",
        capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true }
      }
    ]
  },
  {
    verseKey: "car",
    verseName: "Car Verse",
    unreadCount: 0,
    threads: [
      {
        threadId: "look-car-1",
        title: "Garage lane",
        isGroup: false,
        otherParties: [
          {
            subaccountId: 9301,
            displayName: "sable",
            username: "sable",
            pfp: svgDataUri("#17100f", "#f8c86a", "S")
          }
        ],
        unreadCount: 0,
        lastMessagePreview: "new wrap photos",
        lastMessageAt: "2026-03-08T03:30:00.000Z",
        capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true }
      }
    ]
  }
];
const DEFAULT_LOOK_INTO_THREADS = {
  "aesthetics:look-aesthetic-1": {
    selfSubaccountId: 9001,
    thread: { title: "Late night boards" },
    enterVerseUrl: "/verse/aesthetics?surface=messaging&threadId=look-aesthetic-1",
    messages: [
      {
        messageId: "look-aesthetic-1-msg-1",
        threadId: "look-aesthetic-1",
        senderSubaccountId: 9101,
        senderDisplayName: "titsikisimps4y0u",
        senderPfp: svgDataUri("#0d1230", "#f53b95", "T"),
        text: "Shared media on Main.",
        attachments: [],
        createdAt: "2026-03-13T00:54:00.000Z"
      }
    ],
    pagination: { nextCursor: "2026-03-13T00:54:00.000Z|look-aesthetic-1-msg-1" }
  },
  "aesthetics:look-aesthetic-2": {
    selfSubaccountId: 9001,
    thread: { title: "Velvet studies" },
    enterVerseUrl: "/verse/aesthetics?surface=messaging&threadId=look-aesthetic-2",
    messages: [
      {
        messageId: "look-aesthetic-2-msg-1",
        threadId: "look-aesthetic-2",
        senderSubaccountId: 9102,
        senderDisplayName: "leah spikes",
        senderPfp: svgDataUri("#111018", "#d6d6df", "L"),
        text: "moodboard updated",
        attachments: [],
        createdAt: "2026-03-11T21:14:00.000Z"
      }
    ],
    pagination: { nextCursor: "2026-03-11T21:14:00.000Z|look-aesthetic-2-msg-1" }
  },
  "anime:look-anime-1": {
    selfSubaccountId: 9001,
    thread: { title: "Panel pacing" },
    enterVerseUrl: "/verse/anime?surface=messaging&threadId=look-anime-1",
    messages: [
      {
        messageId: "look-anime-1-msg-1",
        threadId: "look-anime-1",
        senderSubaccountId: 9201,
        senderDisplayName: "manga orbit",
        senderPfp: svgDataUri("#110d1a", "#ffd46a", "M"),
        text: "new chapter references",
        attachments: [],
        createdAt: "2026-03-09T05:16:00.000Z"
      }
    ],
    pagination: { nextCursor: "2026-03-09T05:16:00.000Z|look-anime-1-msg-1" }
  },
  "car:look-car-1": {
    selfSubaccountId: 9001,
    thread: { title: "Garage lane" },
    enterVerseUrl: "/verse/car?surface=messaging&threadId=look-car-1",
    messages: [
      {
        messageId: "look-car-1-msg-1",
        threadId: "look-car-1",
        senderSubaccountId: 9301,
        senderDisplayName: "sable",
        senderPfp: svgDataUri("#17100f", "#f8c86a", "S"),
        text: "new wrap photos",
        attachments: [],
        createdAt: "2026-03-08T03:30:00.000Z"
      }
    ],
    pagination: { nextCursor: "2026-03-08T03:30:00.000Z|look-car-1-msg-1" }
  }
};
async function mockUnauthenticatedApi(page) {
  await page.route("**/rora/main/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/rora/main/csrf", (route) => route.fulfill({ json: { token: "synthetic-csrf" } }));
  await page.route("**/rora/main/auth/signup/eligibility", (route) => route.fulfill({ json: { eligible: true } }));
  await page.route("**/rora/main/auth/signup/mode**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ mode: "public", waitlistUrl: "https://join.rorasocial.com" })
    });
  });
  await page.route("**/rora/main/me", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ message: "not authed" })
    });
  });
}
async function mockAuthenticatedApi(page, options = {}) {
  const feedPages = options.feedPages && options.feedPages.length > 0 ? options.feedPages : options.useDefaultTabletFeed ? DEFAULT_JOINED_FEED_PAGES : [];
  const includeTabletFeedFixture = feedPages.length > 0;
  const includeTabletMessagesFixture = options.useDefaultTabletMessages === true;
  const includePinnedWorkbenchFixture = options.usePinnedWorkbenchFixture === true;
  await page.route("**/rora/main/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();
    if (path.endsWith("/rora/main/csrf")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "visual-csrf-token" }) });
    }
    if (path.endsWith("/rora/main/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: 1001,
            username: "visual_user",
            display_name: "Visual User",
            profile_picture: ""
          }
        })
      });
    }
    if (path.endsWith("/rora/main/legal/consent-status")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          acceptedAll: true,
          requiredVersions: { terms: "current", privacy: "current" },
          acceptedTerms: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" },
          acceptedPrivacy: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" }
        })
      });
    }
    if (path.endsWith("/rora/main/verses/metadata")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ metadata: {} }) });
    }
    if (path.endsWith("/rora/main/verses/joined-list")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(includePinnedWorkbenchFixture ? DEFAULT_PINNED_WORKBENCH : {
          joined: [],
          defaultVerse: "",
          pinned: [],
          favourites: []
        })
      });
    }
    if (path.endsWith("/rora/main/verses/joined")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(includePinnedWorkbenchFixture ? {
          subaccounts: DEFAULT_PINNED_WORKBENCH.joined,
          settingsContext: {
            defaultVerse: DEFAULT_PINNED_WORKBENCH.defaultVerse,
            pinnedVerses: DEFAULT_PINNED_WORKBENCH.pinned,
            favouriteVerses: DEFAULT_PINNED_WORKBENCH.favourites
          }
        } : {
          subaccounts: [],
          settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] }
        })
      });
    }
    if (path.endsWith("/rora/main/verses/hub")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(includePinnedWorkbenchFixture ? {
          joined: DEFAULT_PINNED_WORKBENCH.joined,
          settingsContext: {
            defaultVerse: DEFAULT_PINNED_WORKBENCH.defaultVerse,
            pinnedVerses: DEFAULT_PINNED_WORKBENCH.pinned,
            favouriteVerses: DEFAULT_PINNED_WORKBENCH.favourites
          }
        } : {
          joined: [],
          settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] }
        })
      });
    }
    if (path.endsWith("/rora/main/overview/poll")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(includePinnedWorkbenchFixture ? {
          cockpit: DEFAULT_OVERVIEW_COCKPIT,
          mainUnreadCount: 4
        } : {
          cockpit: { visible: [], overflow: [], deactivated: [] },
          mainUnreadCount: 0
        })
      });
    }
    if (/\/rora\/main\/overview\/panel-data\/[^/]+\/[^/]+$/i.test(path) && method === "GET") {
      const [, , , , , verseKey = "", panelKey = ""] = path.split("/");
      const payload = includePinnedWorkbenchFixture ? DEFAULT_OVERVIEW_PANEL_DATA[`${String(verseKey).toLowerCase()}:${String(panelKey).toLowerCase()}`] || { panelKey, dataSourceKey: "overview.panel", loaded: false, capability: "unavailable", data: null } : { panelKey, dataSourceKey: "overview.panel", loaded: false, capability: "unavailable", data: null };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(payload)
      });
    }
    if (/\/rora\/main\/overview\/subaccount\/\d+\/profile$/i.test(path) && method === "GET") {
      const subaccountId = String(path.split("/").slice(-2, -1)[0] || "");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(includePinnedWorkbenchFixture ? DEFAULT_OVERVIEW_PROFILES[subaccountId] || { profileData: {}, socialCounts: {} } : { profileData: {}, socialCounts: {} })
      });
    }
    if (/\/rora\/main\/overview\/subaccount\/\d+\/content$/i.test(path) && method === "GET") {
      const subaccountId = String(path.split("/").slice(-2, -1)[0] || "");
      const contentType = String(url.searchParams.get("contentType") || "posts").toLowerCase();
      const payload = includePinnedWorkbenchFixture ? DEFAULT_OVERVIEW_CONTENT[subaccountId]?.[contentType] || { items: [], hasMore: false, capability: "unavailable" } : { items: [], hasMore: false, capability: "unavailable" };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...payload,
          dataSourceKey: `overview.${contentType}`
        })
      });
    }
    if (path.endsWith("/rora/main/users/search") && method === "GET") {
      const query = String(url.searchParams.get("q") || "").trim().replace(/^@+/, "").toLowerCase();
      const users = !includeTabletMessagesFixture ? [] : DEFAULT_MESSAGE_CONTACTS.filter((row) => String(row.username || "").toLowerCase().includes(query));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ users })
      });
    }
    if (path.endsWith("/rora/main/messages/contacts")) {
      const query = String(url.searchParams.get("q") || "").trim().toLowerCase();
      const contacts = !includeTabletMessagesFixture ? [] : DEFAULT_MESSAGE_CONTACTS.filter((row) => {
        if (!query) return true;
        return String(row.username || row.name || "").toLowerCase().includes(query);
      });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ contacts })
      });
    }
    if (path.endsWith("/rora/main/messages/threads")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          threads: includeTabletMessagesFixture ? DEFAULT_MESSAGE_THREADS : []
        })
      });
    }
    if (/\/rora\/main\/messages\/threads\/[^/]+$/i.test(path) && method === "GET") {
      const threadId = decodeURIComponent(path.split("/").pop() || "");
      const payload = includeTabletMessagesFixture ? DEFAULT_MESSAGE_THREAD_ROWS[threadId] || { messages: [], pagination: { hasMore: false, nextBefore: null, nextSince: null, limit: 40 } } : { messages: [], pagination: { hasMore: false, nextBefore: null, nextSince: null, limit: 40 } };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(payload)
      });
    }
    if (path.endsWith("/rora/main/messages/look-into")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          summaries: includeTabletMessagesFixture ? DEFAULT_LOOK_INTO_SUMMARIES : []
        })
      });
    }
    if (path.endsWith("/rora/main/messages/look-into/thread")) {
      const verseKey = String(url.searchParams.get("verseKey") || "").trim().toLowerCase();
      const threadId = String(url.searchParams.get("threadId") || "").trim();
      const payload = includeTabletMessagesFixture ? DEFAULT_LOOK_INTO_THREADS[`${verseKey}:${threadId}`] || { selfSubaccountId: 9001, messages: [], pagination: { nextCursor: null }, thread: null, enterVerseUrl: null } : { selfSubaccountId: 9001, messages: [], pagination: { nextCursor: null }, thread: null, enterVerseUrl: null };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(payload)
      });
    }
    if (path.endsWith("/rora/main/calls/active")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ activeCall: null })
      });
    }
    if (path.endsWith("/rora/main/feed/joined-verses")) {
      const before = url.searchParams.get("before");
      const requestedPage = before ? Math.max(0, Number(before.replace("feed-page-", "")) - 1) : 0;
      const pageIndex = Number.isFinite(requestedPage) ? requestedPage : 0;
      const packets = includeTabletFeedFixture && Array.isArray(feedPages[pageIndex]) ? feedPages[pageIndex] : [];
      const hasMore = includeTabletFeedFixture && pageIndex < feedPages.length - 1;
      const nextCursor = hasMore ? `feed-page-${pageIndex + 2}` : null;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          packets,
          hasMore,
          nextCursor
        })
      });
    }
    if (path.endsWith("/rora/main/friends-corner")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          friends: includeTabletFeedFixture ? DEFAULT_FRIENDS_CORNER : []
        })
      });
    }
    if (/\/rora\/main\/friends-corner\/\d+\/posts$/i.test(path)) {
      const friendId = String(path.split("/").slice(-2, -1)[0] || "");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          posts: DEFAULT_FRIEND_POSTS[friendId] || [],
          hasMore: false,
          nextCursor: null
        })
      });
    }
    if (path.endsWith("/rora/main/friends")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          friends: includeTabletFeedFixture ? DEFAULT_FRIENDS_CORNER : []
        })
      });
    }
    if (/\/rora\/main\/feed\/posts\/[^/]+\/interactions$/i.test(path)) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          comments: []
        })
      });
    }
    if (path.includes("/rora/main/inbox")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], unreadCount: 0, hasMore: false, nextCursor: null })
      });
    }
    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
  await page.route("**/verses/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!path.startsWith("/verses/")) {
      return route.fallback();
    }
    if (path.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: 501 }) });
    }
    if (path.includes("/verses/enter/")) {
      const routePayload = {
        id: 501,
        layout: { type: "grid", gap: "12px", padding: "16px", leftWidth: "280px", rightWidth: "340px" },
        regions: { topbar: true, left: true, center: true, right: true },
        features: []
      };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: {
            id: 501,
            key: "aesthetics",
            routes: {
              feed: routePayload,
              messages: routePayload,
              profile: routePayload,
              settings: routePayload
            }
          },
          subAcc: {
            id: 9001,
            versetype: "aesthetics",
            username: "visual_user"
          }
        })
      });
    }
    if (path.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }
    if (/\/verses\/users\/subacc\/\d+\/connections$/i.test(path) && method === "GET") {
      const subaccountId = String(path.split("/").slice(-2, -1)[0] || "");
      const profile = DEFAULT_OVERVIEW_PROFILES[subaccountId] || { socialCounts: {} };
      const followersCount = Number(profile.socialCounts?.followers || 0);
      const followingCount = Number(profile.socialCounts?.following || 0);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          followers: Array.from({ length: followersCount }, (_, index) => ({ id: index + 1 })),
          following: Array.from({ length: followingCount }, (_, index) => ({ id: index + 1 }))
        })
      });
    }
    if (path.endsWith("/verses/activity") && method === "GET") {
      const verseType = String(url.searchParams.get("verseType") || "").toLowerCase();
      const row = verseType === "aesthetics" ? DEFAULT_OVERVIEW_CONTENT["9101"]?.activity?.items || [] : [];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: row })
      });
    }
    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}
async function stabilizeForScreenshot(page) {
  await page.addStyleTag({
    content: `
      *,
      *::before,
      *::after {
        animation-duration: 0ms !important;
        animation-delay: 0ms !important;
        transition-duration: 0ms !important;
        transition-delay: 0ms !important;
        caret-color: transparent !important;
      }
    `
  });
}
async function waitForAppReady(page, selector) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(selector).first()).toBeVisible({ timeout: 12e4 });
  await stabilizeForScreenshot(page);
}
async function expectBackdropBlur(page, selector) {
  const selectors = Array.isArray(selector) ? selector : [selector];
  const diagnostics = [];
  for (const candidate of selectors) {
    const locator = page.locator(candidate).first();
    try {
      await expect(locator).toBeVisible({ timeout: 5e3 });
    } catch {
      diagnostics.push(`${candidate}:not-visible`);
      continue;
    }
    const computedBackdrop = await locator.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return `${style.backdropFilter || ""} ${style.webkitBackdropFilter || ""}`.trim();
    });
    if (computedBackdrop.toLowerCase().includes("blur")) return;
    diagnostics.push(`${candidate}:${computedBackdrop || "<empty>"}`);
  }
  throw new Error(`Backdrop blur missing for selectors: ${diagnostics.join(", ")}`);
}
function snapshotName(prefix, width, height) {
  return `${prefix}-${width}x${height}.png`;
}
const LONG_READER_EXCERPT = Array.from(
  { length: 14 },
  (_, index) => `Section ${index + 1}. Durable systems are built by tracing the details that disappear first: context, ownership, and the reasons behind each decision.`
).join("\n\n");
function art(label, a = "#17131d", b = "#b24f75") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 900"><defs><linearGradient id="g"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="900" fill="url(#g)"/><text x="400" y="470" text-anchor="middle" fill="white" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function packet({
  id,
  verseId,
  verseName,
  recipeKey,
  contentKind,
  bundleLabel,
  itemLabel,
  layout,
  recipeContent,
  mediaUrl = "",
  createdAt
}) {
  const packetType = mediaUrl ? "media" : "post";
  return {
    packetId: `recipe-packet-${id}`,
    packetType,
    renderVariant: "standard",
    enterVerseUrl: `/verse/verse-${verseId}`,
    verse: {
      verseKey: recipeKey === "aesthetics" ? "aesthetics" : "aesthetic_club",
      verseName,
      verseId,
      slug: `verse-${verseId}`,
      recipeKey,
      isSelfVerse: recipeKey !== "aesthetics"
    },
    nav: { verseKey: `verse-${verseId}`, params: { verseId, recipeKey } },
    content: {
      contentId: id,
      contentType: "verse_post",
      contentKind,
      authorUsername: "rora"
    },
    meta: { createdAt, authorUserId: 1, isSaved: false },
    payload: {
      text: recipeContent.excerpt || recipeContent.statement || recipeContent.note || recipeContent.caption || `Post ${id}`,
      stats: { likeCount: 2, commentCount: 1, shareCount: 0 },
      media: mediaUrl ? [{ url: mediaUrl, type: "image" }] : [],
      mediaPresentation: mediaUrl ? {
        contentKind: "image",
        mediaItems: [{ url: mediaUrl, kind: "image", width: 800, height: 900 }]
      } : { contentKind: null, mediaItems: [] },
      extra: {
        recipeContent,
        feedPresentation: { recipeKey, contentKind, bundleLabel, itemLabel, layout }
      },
      actions: [
        { key: "like", endpoint: `/rora/main/feed/posts/${id}/like`, active: false },
        { key: "comment", endpoint: `/rora/main/feed/posts/${id}/interaction` },
        { key: "save", active: false },
        { key: "share", endpoint: "/rora/main/feed/share" },
        { key: "enter_verse", endpoint: `/verse/verse-${verseId}` }
      ]
    }
  };
}
function fixture() {
  const aesthetic = Array.from({ length: 6 }, (_, index) => packet({
    id: `a-${index}`,
    verseId: 1,
    verseName: "Aesthetic Verse",
    recipeKey: "aesthetics",
    contentKind: "aesthetic_post",
    bundleLabel: "Aesthetic posts",
    itemLabel: "post",
    layout: "masonry",
    recipeContent: {},
    mediaUrl: art(`A${index + 1}`),
    createdAt: `2026-08-24T12:${String(59 - index).padStart(2, "0")}:00.000Z`
  }));
  return [
    ...aesthetic,
    packet({
      id: "reader-1",
      verseId: 20,
      verseName: "Field Notes",
      recipeKey: "reader",
      contentKind: "reader_work",
      bundleLabel: "Reader works",
      itemLabel: "work",
      layout: "column",
      recipeContent: { title: "How quiet archives remember", excerpt: LONG_READER_EXCERPT, topic: "Research", resourceIds: ["r1"] },
      createdAt: "2026-08-24T11:20:00.000Z"
    }),
    packet({
      id: "reader-2",
      verseId: 20,
      verseName: "Field Notes",
      recipeKey: "reader",
      contentKind: "reader_work",
      bundleLabel: "Reader works",
      itemLabel: "work",
      layout: "column",
      recipeContent: { title: "Margins as memory", excerpt: "Small annotations become the shape of an archive.", topic: "Essays" },
      createdAt: "2026-08-24T11:10:00.000Z"
    }),
    packet({
      id: "showcase-1",
      verseId: 30,
      verseName: "North Wall",
      recipeKey: "showcase_wall",
      contentKind: "showcase_work",
      bundleLabel: "Showcase works",
      itemLabel: "work",
      layout: "gallery",
      recipeContent: { title: "Afterlight", statement: "A study in shape, reflection, and distance.", medium: "Photography", year: "2026", series: "Night Rooms" },
      mediaUrl: art("Afterlight", "#07131d", "#416bd1"),
      createdAt: "2026-08-24T10:10:00.000Z"
    }),
    packet({
      id: "atlas-1",
      verseId: 40,
      verseName: "Material Index",
      recipeKey: "collection_atlas",
      contentKind: "collection_atlas_entry",
      bundleLabel: "Atlas entries",
      itemLabel: "entry",
      layout: "atlas",
      recipeContent: { title: "Handmade paper sample", note: "Warm fibres and an uneven deckled edge.", sectionLabel: "Materials", sourceType: "reference", tags: ["paper", "texture"] },
      createdAt: "2026-08-24T09:10:00.000Z"
    }),
    packet({
      id: "loop-1",
      verseId: 50,
      verseName: "Signal Garden",
      recipeKey: "discovery_loop",
      contentKind: "discovery_loop_signal",
      bundleLabel: "Discovery signals",
      itemLabel: "signal",
      layout: "mosaic",
      recipeContent: { title: "Green signal", caption: "A prompt-led visual drop.", promptLabel: "Find a living pattern", mediaType: "image", tags: ["nature"] },
      mediaUrl: art("Signal", "#06221d", "#2d9d79"),
      createdAt: "2026-08-24T08:10:00.000Z"
    })
  ];
}

await page.setViewportSize({width:390,height:844});
await mockAuthenticatedApi(page,{feedPages:[fixture()],useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true});
await page.goto('http://127.0.0.1:4187/main/feed');
await page.locator('.main-feed-section.is-phone-feed').waitFor();
}
)(page); const cancel = await (async page => {
  // Extends iMac 273eb62d cancel-resolution.cjs through later canonical
  // resolution and a distinct, explicit subsequent isolated submission.
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(12000);
  const observations=[];
  const journal=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')||'{"rows":[]}').rows.find(r=>r.type==='action')?.value);
  const endpoint='**/verses/20/reader/works/reader-1/discussion';
  const statusEndpoint='**/rora/main/actions/main_comment/*';
  const sheet=page.locator('.main-comments-sheet');
  const open=async()=>{await page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/}).click();await sheet.locator('.main-comments-threads').getByText('Existing root',{exact:true}).waitFor();};
  const reopen=async()=>{await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'}); const notice=page.locator('.rora-service-dialog'); if(await notice.count()){await notice.getByRole('button',{name:'Close',exact:true}).click();await notice.waitFor({state:'detached'});} await open();};
  const bounded=async(log,start)=>{await page.waitForFunction(()=>document.querySelector('.main-pending-comment')?.getAttribute('aria-busy')==='false');await page.waitForTimeout(1600);assert(log.filter(x=>x.method==='GET').length-start===2,'Expected exactly two bounded status reads: '+JSON.stringify(log));};
  for(const mode of ['uncertain-root','definite-reply']) {
    await page.evaluate(()=>localStorage.removeItem('rora.recovery.v1'));await page.reload();await page.locator('.main-feed-section').waitFor();
    const definite=mode.startsWith('definite'),reply=mode.endsWith('reply');
    let resolution='missing',firstId,firstBody,canComment=true;
    const log=[],saved=[];
    const root={id:'root-1',text:'Existing root',createdAt:'2026-10-13T00:00:00Z',author:{displayName:'Root persona'},replies:[]};
    const canonical={id:'resolved-comment',text:'Original cancelled payload',parentId:reply?root.id:null,createdAt:'2026-10-14T00:00:00Z',author:{displayName:'Resolved Verse persona'},replies:[]};
    await page.route(endpoint,r=>{
      if(r.request().method()==='GET') {
        const comments=[...(resolution==='committed'&&!definite?[canonical]:[]),...saved];
        const roots=[{...root,replies:comments.filter(x=>x.parentId===root.id)},...comments.filter(x=>!x.parentId)];
        return r.fulfill({json:{threads:roots,capabilities:{canComment,canReply:canComment}}});
      }
      const body=r.request().postDataJSON(),id=r.request().headers()['idempotency-key'];log.push({method:'POST',body,id});
      if(!firstId){firstId=id;firstBody=body;return definite?r.fulfill({status:403,json:{code:'discussion_forbidden',message:'Access ended'}}):r.abort('failed');}
      assert(id!==firstId,'Stopped operation was resent');
      const next={id:'legitimate-next',text:body.text,parentId:body.parentId||null,createdAt:'2026-10-14T00:01:00Z',author:{displayName:'Current Verse persona'},replies:[]};saved.push(next);
      return r.fulfill({status:201,json:{comment:next}});
    });
    await page.route(statusEndpoint,r=>{
      const id=r.request().url().split('/').at(-1);log.push({method:'GET',id,resolution});
      assert(id===firstId,'Resolution looked up a different operation');
      if(resolution==='missing')return r.fulfill({status:404,json:{code:'operation_not_found'}});
      if(resolution==='access-loss')return r.fulfill({status:403,json:{code:'discussion_forbidden'}});
      if(resolution==='expired')return r.fulfill({status:410,json:{code:'operation_expired'}});
      const interaction={...canonical,postId:resolution==='wrong-work'?'different-work':'reader-1',
        parentId:resolution==='wrong-parent'?'different-root':canonical.parentId,text:resolution==='wrong-text'?'Different text':canonical.text};
      return r.fulfill({json:{state:'committed',committed:true,result:{interaction}}});
    });
    await open();if(reply)await sheet.getByRole('button',{name:'Reply',exact:true}).click();
    await sheet.getByRole('textbox').fill(canonical.text);await sheet.getByRole('button',{name:'Send discussion entry'}).click();
    await sheet.getByRole('button',{name:'Cancel',exact:true}).waitFor();
    const before=await journal();assert(before?.state===(definite?'failed':'unknown'),'Unexpected initial journal state');
    const later='A later legitimate comment';await sheet.getByRole('textbox').fill(later);
    const readsBefore=log.filter(x=>x.method==='GET').length;
    await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
    if(definite) {
      await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
      assert(!await journal(),'Definite noncommit remained reserved');
      assert(log.filter(x=>x.method==='GET').length===readsBefore,'Definite refusal unnecessarily queried status');
      canComment=false;await reopen();assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Release bypassed current capability');
      canComment=true;resolution='committed';
    } else {
      await sheet.getByText('Further attempts cancelled. This may already have been sent.',{exact:true}).last().waitFor();
      // No result yet: this local stop alone must not release or silently POST.
      await bounded(log,readsBefore);
      const stopped=await journal();assert(stopped?.stopped&&stopped.id===before.id&&JSON.stringify(stopped.snapshot)===JSON.stringify(before.snapshot),'Stop changed or erased evidence');
      assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Uncertainty released slot');
      resolution=mode.startsWith('uncertain')?'committed':mode;
    }
    await page.reload();await page.locator('.main-feed-section').waitFor();const readsAtReload=log.filter(x=>x.method==='GET').length;await open();
    if(!definite&&!mode.startsWith('uncertain')) {
      await bounded(log,readsAtReload);
      const retained=await journal();assert(retained?.stopped&&retained.id===before.id&&JSON.stringify(retained.snapshot)===JSON.stringify(before.snapshot),'Access/expiry/mismatch lost evidence');
      assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Access/expiry/mismatch released slot');
      assert(await sheet.getByRole('button',{name:/retry|check outcome/i}).count()===0,'Technical retry control returned after stop');
      // Still-open recovery is bounded. A later visit may safely re-read.
      resolution='committed';await reopen();
    }
    await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
    if(!definite)await sheet.getByText('Resolved Verse persona',{exact:true}).waitFor();
    assert(!await journal(),'Matched resolution did not release journal');
    assert(await sheet.getByText(canonical.text,{exact:true}).count()===(definite?0:1),'Canonical/grey duplicate survived');
    assert(await sheet.getByRole('textbox').inputValue()===later,'Later draft was cleared');
    assert((await sheet.locator('.main-comments-replying').count()>0)===reply,'Later draft lost its reply identity');
    assert(await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Resolved slot still blocks Send');
    assert(log.filter(x=>x.method==='POST').length===1,'Cancel/reload/resolution resent submission');
    await sheet.getByRole('button',{name:'Send discussion entry'}).click();await sheet.locator('.main-comments-threads').getByText(later,{exact:true}).waitFor();await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
    const posts=log.filter(x=>x.method==='POST');
    assert(posts.length===2&&posts[1].id!==firstId&&posts[1].body.operationId===posts[1].id,'Subsequent legitimate submission identity incorrect');
    assert(posts[1].body.text===later&&(posts[1].body.parentId||null)===(reply?root.id:null),'Subsequent payload lost text/reply');
    assert(posts[0].body.operationId===firstId&&JSON.stringify(posts[0].body)===JSON.stringify(firstBody),'Original body/ID changed');
    assert(await sheet.locator('.main-comments-threads').getByText(later,{exact:true}).count()===1,'Subsequent submission duplicated');
    assert(!await journal(),'Subsequent acknowledgment left journal');
    await page.reload();await page.locator('.main-feed-section').waitFor();await open();
    assert(await sheet.locator('.main-comments-threads').getByText(later,{exact:true}).count()===1&&log.filter(x=>x.method==='POST').length===2,'Restart resurrected or resent resolved intent');
    assert(!await journal(),'Resolved journal resurrected after reload');
    observations.push({mode,posts:2,originalPosts:1,reads:log.filter(x=>x.method==='GET').length,canonicalCopies:definite?0:1,laterDraftAndReplyPreserved:true,subsequentDistinctSubmission:true,resolvedJournalAbsentAfterReload:true,noCancelEndpoint:true});
    await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await page.unroute(endpoint);await page.unroute(statusEndpoint);
  }
  return observations;
}
)(page); return {atUtc:new Date().toISOString(),cancel}; }