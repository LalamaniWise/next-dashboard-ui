import { ImageResponse } from "next/og";
import { achievementCourse, achievementHeadline, readShareToken } from "@/lib/achievementShare";
import { isHexColor } from "@/lib/branding";
import { getSettings } from "@/lib/schoolSettings";

export const alt = "A learner's achievement";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const line = { display: "flex", justifyContent: "center", textAlign: "center", maxWidth: 980 } as const;

// The picture social media show for a shared achievement, and the one
// learners download to post on Instagram or TikTok
const Image = async ({ params }: { params: Promise<{ token: string }> }) => {
  const a = await readShareToken((await params).token);
  const settings = await getSettings();
  const brand = isHexColor(settings.brandColor) ? settings.brandColor : "#4f46e5";
  const percent = a && a.totalXp ? Math.floor((a.xp / a.totalXp) * 100) : 0;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f8fafc", padding: 48 }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "white",
            borderRadius: 32,
            border: `12px solid ${brand}`,
            padding: 40,
            textAlign: "center",
          }}
        >
          {/* Every box with text is its own centred flex line: the image renderer has no inline layout */}
          <div style={{ ...line, fontSize: 30, letterSpacing: 6, color: "#64748b" }}>{settings.schoolName.toUpperCase()}</div>
          {a ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ ...line, marginTop: 28, fontSize: 30, color: brand, fontWeight: 700 }}>
                {a.milestone === 100 ? "FULL MARKS" : a.milestone >= 70 ? "CERTIFICATE OF COMPLETION" : `MILESTONE: ${a.milestone}% XP`}
              </div>
              <div style={{ ...line, marginTop: 20, fontSize: 52, fontWeight: 700, color: "#0f172a", lineHeight: 1.15 }}>
                {achievementHeadline(a)}
              </div>
              <div style={{ ...line, marginTop: 20, fontSize: 40, color: "#334155" }}>{achievementCourse(a)}</div>
              <div style={{ marginTop: 36, display: "flex", width: 760, height: 28, borderRadius: 14, background: "#e2e8f0" }}>
                <div style={{ display: "flex", width: `${percent}%`, height: 28, borderRadius: 14, background: brand }} />
              </div>
              <div style={{ ...line, marginTop: 14, fontSize: 30, color: "#475569" }}>
                {`${a.xp} XP · ${percent}% of the term's learning XP`}
              </div>
            </div>
          ) : (
            <div style={{ ...line, marginTop: 28, fontSize: 56, fontWeight: 700, color: "#0f172a" }}>Learning achievements</div>
          )}
        </div>
      </div>
    ),
    size
  );
};

export default Image;
