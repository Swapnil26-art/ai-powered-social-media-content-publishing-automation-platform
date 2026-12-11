import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { PostsView } from "./posts-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Posts" };

export default async function PostsPage() {
  const user = await requireUser();
  return (
    <Suspense fallback={null}>
      <PostsView role={user.role} />
    </Suspense>
  );
}
