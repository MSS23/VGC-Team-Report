import { ImageResponse } from "next/og";
import { loadFonts } from "@/lib/sharing/link-preview-image";
import { CARD_COLORS } from "@/lib/utils/team-card";
import { typeField } from "@/lib/utils/type-colors";

export const alt = "VGC Team Report: build and share Pokémon VGC team reports";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Google crops this picture to the square in its middle (x 285 to 915) and shows it about 92 px wide.
// So the name stands large inside that square, and only plain colour lies outside it.
const LANE = 96;
const LEAN = 48;

/** Three leaning lanes in type colours, as on the team cards. */
function Lanes({ types, left }: { types: string[]; left: number }) {
  return types.map((type, i) => {
    const x = left + i * LANE;
    return <polygon key={type} fill={typeField([type]).ground} points={`${x + LEAN},0 ${x + LEAN + LANE - 6},0 ${x + LANE - 6},630 ${x},630`} />;
  });
}

export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: CARD_COLORS.ground, color: CARD_COLORS.ink, fontFamily: "Sora", fontWeight: 800 }}>
        <svg width={size.width} height={size.height} viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
          {Lanes({ types: ["Fire", "Water", "Grass"], left: -52 })}
          {Lanes({ types: ["Electric", "Psychic", "Dragon"], left: 918 })}
        </svg>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 140, lineHeight: 1, letterSpacing: "-0.04em" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            VGC
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 104, height: 104, borderRadius: 52, background: CARD_COLORS.rose }}>
              <div style={{ width: 38, height: 38, borderRadius: 19, background: "#FFFFFF" }} />
            </div>
          </div>
          <div>Team</div>
          <div style={{ color: CARD_COLORS.rose }}>Report</div>
        </div>
      </div>
    ),
    // The link preview of a private or failed report uses this picture too, so a missing font must not fail it.
    { ...size, fonts: await loadFonts().catch(() => undefined) },
  );
}
