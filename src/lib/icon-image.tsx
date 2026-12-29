import { ImageResponse } from "next/og";

const DROP = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 2C12 10 6 14 6 20a10 10 0 0 0 20 0C26 14 20 10 16 2z" fill="#ff6b6b"/></svg>')}`;

export function iconImage(size: number) {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f2f3a" }}>
      <img src={DROP} width={size * 0.6} height={size * 0.6} alt="" />
    </div>,
    { width: size, height: size },
  );
}
