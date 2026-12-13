-- Playlists the app keeps itself, and the same playlist on YouTube
ALTER TABLE "Playlist" ADD COLUMN "autoKey" TEXT;
ALTER TABLE "Playlist" ADD COLUMN "youtubePlaylistId" TEXT;
CREATE UNIQUE INDEX "Playlist_autoKey_key" ON "Playlist"("autoKey");

-- When the video service last asked for videos to post
ALTER TABLE "Setting" ADD COLUMN "socialWorkerSeenAt" DATETIME;

-- Where the video service finds a video's MP4
ALTER TABLE "Video" ADD COLUMN "source" TEXT;

-- Posts to YouTube playlists, Facebook and TikTok, queued when a video is published
CREATE TABLE "SocialPost" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "videoId" INTEGER NOT NULL,
    "platform" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "externalId" TEXT,
    "url" TEXT,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SocialPost_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SocialPost_status_idx" ON "SocialPost"("status");
CREATE UNIQUE INDEX "SocialPost_videoId_platform_key" ON "SocialPost"("videoId", "platform");
