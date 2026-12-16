import { ImageResponse } from "next/og";
import { Mark } from "@/components/Brand";

export const alt = "ReflectAI — Inside your interview brain.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        height: "100%",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#F5F5EE",
        color: "#29252D",
        padding: "74px 90px",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", fontSize: 42, fontWeight: 700, letterSpacing: -2 }}
      >
        <div style={{ display: "flex", width: 50, height: 50, marginRight: 14, color: "#7554a8" }}>
          <Mark />
        </div>
        ReflectAI
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 104,
          letterSpacing: -6,
          flexDirection: "column",
          marginTop: 73,
          lineHeight: 1.04,
        }}
      >
        Inside your <span style={{ color: "#7554a8" }}>interview brain.</span>
      </div>
      <div style={{ display: "flex", fontSize: 32, marginTop: 66 }}>
        Practise an interview. Review your answers. Try again.
      </div>
    </div>,
    size,
  );
}
