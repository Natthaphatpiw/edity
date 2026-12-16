"use client";

/** the last resort, when even the root layout fails: it carries its own styles because none of ours load here */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="th">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "linear-gradient(180deg, #b9d7f9 0, #f2f4f7 320px)",
          backgroundColor: "#f2f4f7",
          color: "#16191d",
          fontFamily: '"Noto Sans Thai", Thonburi, sans-serif',
          lineHeight: 1.6,
        }}
      >
        <title>เปิดไม่สำเร็จ | Edity</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <main style={{ maxWidth: 432, margin: "0 auto", padding: "12vh 16px 40px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- nothing of ours is sure to load here, the image optimizer included */}
          <img src="/brand/edity-star-sm.webp" alt="" width={160} height={158} style={{ display: "block", margin: "0 auto -34px" }} />
          <div
            style={{
              position: "relative",
              padding: "32px 24px 24px",
              borderRadius: 28,
              border: "1.5px solid #fff",
              background: "linear-gradient(180deg, #ffffff, #f9fafc)",
              boxShadow: "0 1px 2px rgb(30 42 60 / 0.05), 0 14px 30px -14px rgb(30 42 60 / 0.22)",
              textAlign: "center",
            }}
          >
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: 1.35 }}>Edity เปิดไม่สำเร็จ</h1>
            <p style={{ margin: "6px 0 22px", fontSize: 16, color: "#3a424b" }}>งานที่บันทึกไว้แล้วยังอยู่ครบ ลองเปิดใหม่อีกครั้ง</p>
            <button
              type="button"
              onClick={() => retry()}
              style={{ width: "100%", minHeight: 54, border: 0, borderRadius: 999, background: "#16191d", color: "#fff", font: "inherit", fontSize: 16, fontWeight: 600, cursor: "pointer" }}
            >
              ลองอีกครั้ง
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
