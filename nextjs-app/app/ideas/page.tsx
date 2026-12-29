import { getIdeas } from '@/app/lib/ideas';
import IdeasView from '@/app/components/ideas/IdeasView';

export const dynamic = 'force-dynamic';

export default async function IdeasPage() {
  return <IdeasView ideas={await getIdeas()} />;
}
