import type {Insight} from '../report';
import {CategoryIcon} from './CategoryIcon';
import {WithNames} from './Name';

/** "What stands out", kept quiet: a short plain list at the end of the overview, every note shown. */
export function Insights({insights}: {insights: Insight[]}) {
  if (insights.length === 0) return null;
  return (
    <section className="notes" aria-labelledby="notes-title">
      <h2 id="notes-title">Notes</h2>
      <ul>
        {insights.map(insight => (
          <li key={insight.text}>
            <CategoryIcon icon={insight.icon} />
            <span>
              <WithNames text={insight.text} names={insight.names} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
