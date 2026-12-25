export const languages = {
  en: "English",
} as const;

export const defaultLang = "en" as const;

export type Locale = keyof typeof languages;

export const showDefaultLang = false;

export const ui = {
  en: {
    "meta.title": "Kiroku: A calm, self-hosted workspace",
    "meta.description":
      "Capture thoughts, save rich links, and track tasks on your own server. Built for web and mobile with 16 themes.",
    "nav.homeLabel": "Kiroku home",
    "nav.features": "Features",
    "nav.previews": "Previews",
    "nav.themes": "Themes",
    "nav.roadmap": "Roadmap",
    "nav.install": "Install",
    "nav.github": "GitHub",
    "nav.themeButton": "Theme",
    "nav.docs": "Docs",
    "nav.openMenu": "Open menu",
    "nav.closeMenu": "Close menu",
    "hero.title": "A calm, self-hosted workspace.",
    "hero.subtitle":
      "Capture memos, rich links, and tasks on infrastructure you control.",
    "hero.primaryAction": "Self-host Kiroku",
    "hero.secondaryAction": "View on GitHub",
    "hero.quickThemesLabel": "Try a theme",
    "hero.allThemesLink": "All 16 themes",
    "features.title": "Everything ready today",
    "features.lead":
      "Built around a chronological memo stream so you capture first and organize later.",
    "features.capture.title": "Capture and organize",
    "features.capture.item1":
      "Markdown memos with links, lists, checklists, and code blocks",
    "features.capture.item2":
      "Date-grouped stream with pinning and search by tag, date, content, or status",
    "features.capture.item3":
      "Color-coded tags with a configurable default tag for new memos",
    "features.capture.item4":
      "Threaded replies, media attachments, trash recovery, and inline or below link previews",
    "features.tasks.title": "Tasks",
    "features.tasks.item1": "Named, color-coded task lists on web and mobile",
    "features.tasks.item2":
      "Built-in views for today, upcoming, and completed items",
    "features.tasks.item3":
      "Due dates, scheduled dates, priorities, checklists, tags, and notes",
    "features.tasks.item4":
      "Complete, cancel, edit, and clear finished tasks in place",
    "features.privacy.title": "Privacy and control",
    "features.privacy.item1":
      "Six-digit PIN lock keeps private memos hidden until unlocked",
    "features.privacy.item2":
      "Option to make every new memo private by default",
    "features.privacy.item3":
      "Export memos and tags to CSV or restore from a CSV backup",
    "features.privacy.item4":
      "Keyboard-first web flow: N writes, / searches, J and K navigate, ? opens shortcuts",
    "features.platforms.title": "Web and mobile clients",
    "features.platforms.item1": "Browser client served locally on port 3001",
    "features.platforms.item2":
      "Expo companion for iOS and Android connecting to your own server URL",
    "features.platforms.item3":
      "Bun API server with interactive OpenAPI docs on port 3000",
    "features.platforms.item4":
      "S3-compatible media storage via MinIO, or local disk in development",
    "previews.title": "Rich link previews",
    "previews.lead":
      "Readable cards built from everyday web links, even when a site skips metadata.",
    "previews.maps.title": "Google Maps and places",
    "previews.maps.body":
      "Supports short links with interactive OpenStreetMap, VersaTiles, or Liberty map styles.",
    "previews.video.title": "Video and social",
    "previews.video.body":
      "YouTube, Vimeo, Twitch, X/Twitter, Pinterest, and direct image or video URLs.",
    "previews.music.title": "Music",
    "previews.music.body":
      "Rich cards for Spotify, Apple Music, and Deezer tracks and albums.",
    "previews.media.title": "Games, film, and books",
    "previews.media.body":
      "Steam, Epic Games, IMDb, and Hardcover, with optional Hardcover and TMDB API keys.",
    "previews.commerce.title": "Products and events",
    "previews.commerce.body":
      "Displays available price, rating, date, and venue details when provided.",
    "themes.title": "Sixteen themes, light or dark",
    "themes.lead":
      "Pick any palette below to repaint this page with the exact tokens used in Kiroku web and mobile.",
    "themes.modeLabel": "Color mode",
    "themes.selectedPrefix": "Active theme:",
    "themes.syncNote":
      "Saved in local storage with the same preference key as the web app.",
    "roadmap.title": "In progress and planned",
    "roadmap.lead":
      "Kiroku is actively developed. Here is what ships today and what comes next.",
    "roadmap.colArea": "Area",
    "roadmap.colStatus": "Status",
    "roadmap.colDetails": "Details",
    "roadmap.statusAvailable": "Available",
    "roadmap.statusInProgress": "In progress",
    "roadmap.statusPlanned": "Planned",
    "roadmap.rowStream.area": "Memo stream, tags, PIN privacy, themes",
    "roadmap.rowStream.details": "Web and mobile companion",
    "roadmap.rowPreviews.area": "Rich link previews",
    "roadmap.rowPreviews.details":
      "Web and mobile; embed behavior varies by provider",
    "roadmap.rowCsv.area": "CSV export and backup import",
    "roadmap.rowCsv.details": "Available on web",
    "roadmap.rowTasks.area": "Task lists and management",
    "roadmap.rowTasks.details": "Web and mobile companion",
    "roadmap.rowNotes.area": "Notes",
    "roadmap.rowNotes.details":
      "Long-form Markdown documents with titles, live preview, shared tags, search, and pinning",
    "roadmap.rowCalendar.area": "Calendar",
    "roadmap.rowCalendar.details":
      "Monthly and weekly views combining memos, notes, and scheduled tasks by date",
    "roadmap.rowRules.area": "Automation rules",
    "roadmap.rowRules.details":
      "Auto-tagging by keyword or domain, conditional privacy, scheduled templates, and webhook capture routing",
    "install.title": "Start on your own server",
    "install.lead":
      "Install scripts verify prerequisites, create environment files, and launch Docker Compose.",
    "install.unixLabel": "macOS, Linux, and WSL2",
    "install.windowsLabel": "Windows PowerShell",
    "install.copy": "Copy",
    "install.copied": "Copied",
    "install.dockerNote":
      "Default Compose ports: web on 3001, API on 3000, PostgreSQL on 5432, MinIO on 9000 and 9001. Published container images are available at ghcr.io/blankriser/kiroku-server and ghcr.io/blankriser/kiroku-web.",
    "install.sourceAction": "Browse source on GitHub",
    "install.issuesAction": "Report an issue",
    "footer.tagline":
      "A calm, self-hosted workspace for the things worth remembering.",
    "footer.docsNote": "Documentation site coming in a future release.",
    "footer.platforms": "Web, Expo (iOS and Android), Docker Compose",
    "footer.repo": "GitHub repository",
    "footer.issues": "Issues",
    "footer.apiDocs": "Local API docs",
  },
} as const;

export type UiKey = keyof (typeof ui)[typeof defaultLang];
