import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { getSkillBySlug, getAllSlugs } from "@/lib/skills";
import { ChatContainer } from "@/components/chat/chat-container";
import { ChatErrorBoundary } from "@/components/chat/chat-error-boundary";

export function generateStaticParams() {
  const slugs = getAllSlugs();
  return slugs.flatMap((slug) =>
    routing.locales.map((locale) => ({ slug, locale }))
  );
}

export default async function ChatPage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  const skill = getSkillBySlug(slug, locale);
  if (!skill) notFound();

  return (
    <ChatErrorBoundary>
      <ChatContainer skill={skill} />
    </ChatErrorBoundary>
  );
}
