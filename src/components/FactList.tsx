import type {Fact} from '../stats';
import {CategoryIcon} from './CategoryIcon';
import {WithNames} from './Name';

/** The facts as a grid of tiles: an icon, what it is, the big value, a line of detail. */
export function FactList({facts}: {facts: Fact[]}) {
  return (
    <ul className="facts-grid">
      {facts.map(fact => (
        <li key={fact.title}>
          <span className="fact-icon">
            <CategoryIcon icon={fact.icon} />
          </span>
          <span className="fact-title">{fact.title}</span>
          <strong className="fact-value">
            <WithNames text={fact.value} names={fact.names} />
          </strong>
          <span className="fact-detail">
            <WithNames text={fact.detail} names={fact.names} />
          </span>
        </li>
      ))}
    </ul>
  );
}
