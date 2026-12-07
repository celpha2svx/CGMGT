import type { Metadata } from 'next';
import { ReviewPage } from '@/components/ReviewPage';

export const metadata: Metadata = {
  title: 'Review student details',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function ReviewRoute({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  return <ReviewPage batchId={batchId} />;
}