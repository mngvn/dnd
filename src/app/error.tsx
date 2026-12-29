'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-prose px-5 pt-32">
      <h1 className="text-4xl">Something broke</h1>
      <p className="mt-4 mb-6 font-story text-xl">
        Your campaign is safe: it is saved after every action. Try loading the page again.
      </p>
      <button className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
