"use client";

/** the last resort, when even the root layout fails: it carries its own styles because none of ours load here */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="th">
      <body style={{ margin: 0, background: "#fff", color: "#16191d", fontFamily: '"IBM Plex Sans Thai", "Noto Sans Thai", Thonburi, sans-serif', lineHeight: 1.65 }}>
        <title>เปิดไม่สำเร็จ | Edity</title>
        <main style={{ maxWidth: 560, margin: "0 auto", padding: "18vh 20px 40px" }}>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.3 }}>Edity เปิดไม่สำเร็จ</h1>
          <p style={{ margin: "12px 0 28px", fontSize: 17 }}>งานที่บันทึกไว้แล้วยังอยู่ครบ ลองเปิดใหม่อีกครั้ง</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "0 22px", border: 0, borderRadius: 999, background: "#16191d", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }}>
            ลองอีกครั้ง
          </button>
        </main>
      </body>
    </html>
  );
}
