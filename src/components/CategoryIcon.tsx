import {iconShape} from '../icons';

/**
 * A category's or a fact's icon: lines in the text's colour over a lighter shape. Both name it with an emoji, which
 * picks the icon; one with no icon of its own shows as the emoji.
 */
export function CategoryIcon({icon}: {icon: string | undefined}) {
  const shape = icon ? iconShape(icon) : undefined;
  if (!shape) return <span aria-hidden="true">{icon}</span>;
  return (
    <svg className="category-icon" viewBox="0 0 256 256" aria-hidden="true">
      <path className="category-icon-tone" d={shape.tone} />
      <path d={shape.line} />
    </svg>
  );
}
