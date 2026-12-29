import Link from 'next/link';
import { ScenePage } from '@/components/scene-page';

export default function NotFound() {
  return (
    <ScenePage scene="swamp">
      <h1 className="pt-24 text-5xl">The path ends here</h1>
      <p className="mt-4 mb-6 max-w-prose font-story text-xl">
        This campaign does not exist, or you have not been invited to it.
      </p>
      <Link className="btn btn-primary" href="/">
        Back to your campaigns
      </Link>
    </ScenePage>
  );
}
