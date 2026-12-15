/** A list card's outline: a title, then rows of a ring and a name. */
function ListOutline({rows}: {rows: number}) {
  return (
    <section className="card">
      <span className="skeleton is-title" />
      {Array.from({length: rows}, (_value, index) => (
        <div key={index} className="skeleton-row">
          <span className="skeleton is-ring" />
          <span className="skeleton is-line" style={{width: `${55 - index * 6}%`}} />
        </div>
      ))}
    </section>
  );
}

/**
 * The overview's outline, in grey, while the owner's payments load: the period bar, the screen with its total and its
 * chart, the categories' knobs, then the latest payments. It takes the place of the page without moving it once the data is in.
 */
export function OverviewSkeleton() {
  return (
    <div className="skeleton-view" role="status" aria-busy="true" aria-label="Loading your spending">
      <div className="skeleton-toolbar">
        <span className="skeleton is-pill" style={{width: 'min(300px, 56%)'}} />
        <span className="skeleton is-pill" style={{width: 'min(170px, 34%)'}} />
      </div>
      <section className="receipt">
        <span className="skeleton is-line" style={{width: '24%'}} />
        <span className="skeleton is-hero" />
        <span className="skeleton is-line" style={{width: '100%'}} />
        <span className="skeleton is-chart" />
      </section>
      <div className="knobs">
        {Array.from({length: 4}, (_value, index) => (
          <span key={index} className="skeleton is-knob" />
        ))}
      </div>
      <ListOutline rows={5} />
    </div>
  );
}
