// src/components/detail/DescriptionCard.js
// The listing's story, set as prose on the page rather than inside a card —
// C&B runs description straight into the column. The spec summary is kept as a
// bold lead-in so a listing that never filled the description field still opens
// with real data instead of an apology.
export default function DescriptionCard({ car, specString = "" }) {
  const body =
    car.description?.trim() ||
    "No written description on this listing yet. Message the BIDGARI team for condition, service history, and viewing times.";

  return (
    <section aria-labelledby="listing-description-heading">
      <h2
        id="listing-description-heading"
        className="border-b border-[var(--border-strong)] pb-2.5 text-[17px] font-bold tracking-tight text-text"
      >
        Description
      </h2>
      <div className="pt-4 text-[14.5px] leading-[1.75] text-[var(--text-secondary)]">
        <p className="whitespace-pre-wrap">
          {specString ? <span className="font-semibold text-text">{specString}.</span> : null}{" "}
          {body}
        </p>
      </div>
    </section>
  );
}
