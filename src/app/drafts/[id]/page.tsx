import { DraftEditor } from "@/components/DraftEditor";
import { currentUser } from "@/lib/users";

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  return <DraftEditor key={`${id}-${user.role}`} versionId={id} role={user.role} userId={user.id} />;
}
