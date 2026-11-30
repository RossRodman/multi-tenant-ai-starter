import { AssistantView } from "./view";

export default async function NewAssistantChat({ params }: { params: Promise<{ slug: string }> }) {
  return <AssistantView slug={(await params).slug} />;
}
