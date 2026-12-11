import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "ลงประกาศงาน" };

/** Posting a job lives in the employer area now; old links and bookmarks land there. */
export default function NewJobPage() {
  redirect("/employer/jobs/new");
}
