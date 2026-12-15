import {iconShape} from '../icons';

/**
 * A category's or a fact's icon: pixels in the text's colour. Both name it with an emoji, which picks the icon; one with
 * no icon of its own shows as the emoji.
 */
export function CategoryIcon({icon}: {icon: string | undefined}) {
  const shape = icon ? iconShape(icon) : undefined;
  if (!shape) return <span aria-hidden="true">{icon}</span>;
  return (
    <svg className="category-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path d={shape.path} />
    </svg>
  );
}
