import Link from "next/link";

export default function HistoryPage() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Moderation history</h1>
      <p>
        History is shown for an individual listing and is read-only. Open a
        listing from the review queue to view its recorded decisions.
      </p>
      <Link className="underline" href="/admin/moderation/listings">
        Browse listing review queue
      </Link>
    </section>
  );
}
