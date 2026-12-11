import { requireUser } from "@/lib/auth";
import { PostDetailView } from "./post-detail-view";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return { title: `Post ${id.slice(-6)}` };
}

export default async function PostDetailPage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;

  return (
    <PostDetailView
      postId={id}
      role={user.role}
      currentUserId={user.id}
      workspaceName={user.workspace.name}
    />
  );
}
