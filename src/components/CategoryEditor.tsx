import {useEffect, useState} from 'react';
import {
  BUILT_IN,
  type Categories,
  type Category,
  colourStyle,
  DEFAULT_ICON,
  groupColour,
  GROUPS,
  LEFT_OUT,
  movedGroup,
  newCategoryKey,
  oneIcon,
  usualGroup,
} from '../categories';
import type {CategoryKey, GroupKey} from '../types';
import {useDialog} from '../useDialog';
import {Name} from './Name';

interface Props {
  categories: Categories;
  /** The store the editor was opened for: a category added now is picked for it. */
  forStore: string | null;
  onSave: (list: Category[], added: CategoryKey | null) => void;
  onClose: () => void;
}

function differs(category: Category) {
  const original = BUILT_IN.find(item => item.key === category.key);
  return (
    original &&
    (original.label !== category.label ||
      original.icon !== category.icon ||
      original.spending !== category.spending ||
      movedGroup(category))
  );
}

/**
 * Rename categories, change their icon, whether they count as spending and their group (Hobbies gives each a tile in
 * the fun stats), add new ones and delete those. A new one starts in Everything else.
 */
export function CategoryEditor({categories, forStore, onSave, onClose}: Props) {
  const {ref: dialogRef, onKeyDown: onDialogKeyDown, close: closeDialog} = useDialog();
  const [draft, setDraft] = useState<Category[]>(categories.list);
  const [added, setAdded] = useState<CategoryKey | null>(null);
  // The category opened for editing: the list reads as names only, one opens at a time.
  const [open, setOpen] = useState<CategoryKey | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');

  const update = (key: CategoryKey, change: Partial<Category>) =>
    setDraft(draft.map(category => (category.key === key ? {...category, ...change} : category)));

  // The categories under their groups, in the groups' order, then those that are not spending: where each one stands.
  // A category given another group moves under it at once.
  const sections = [
    ...GROUPS.map(group => ({
      key: group.key,
      title: `${group.icon} ${group.label}`,
      colour: groupColour(group.key),
      items: draft.filter(category => category.spending && (category.group ?? usualGroup(category.key)) === group.key),
    })),
    {key: 'not-spending', title: 'Not spending', colour: null, items: draft.filter(category => !category.spending)},
  ].filter(section => section.items.length > 0);

  // A category just added shows where it landed, in Everything else.
  useEffect(() => {
    if (added) dialogRef.current?.querySelector('.category-list .is-new')?.scrollIntoView({block: 'nearest'});
  }, [added, dialogRef]);

  /** The list with the category typed in the add row (before Other), if a name is typed. */
  function withTyped(list: Category[]) {
    const label = name.trim();
    if (!label) return {list, key: null};
    const category: Category = {
      key: newCategoryKey(label),
      label,
      icon: icon || DEFAULT_ICON,
      spending: true,
      custom: true,
      group: 'other',
    };
    const other = list.findIndex(item => item.key === 'other');
    return {list: [...list.slice(0, other), category, ...list.slice(other)], key: category.key};
  }

  function add() {
    const typed = withTyped(draft);
    if (!typed.key) return;
    setDraft(typed.list);
    setAdded(typed.key);
    setOpen(typed.key);
    setName('');
    setIcon('');
  }

  function save() {
    // A name typed but not added yet is added: pressing Save right after typing is the natural move.
    const typed = withTyped(draft);
    // An emptied name or icon goes back to what it was.
    const cleaned = typed.list.map(category => {
      const before = categories.byKey[category.key] ?? category;
      return {...category, label: category.label.trim() || before.label, icon: category.icon.trim() || before.icon};
    });
    const newKey = typed.key ?? added;
    onSave(cleaned, newKey && cleaned.some(category => category.key === newKey) ? newKey : null);
    closeDialog();
  }

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={onDialogKeyDown}
      className="dialog"
      aria-labelledby="category-editor-title"
      onClose={onClose}
    >
      <header className="dialog-head">
        <h2 id="category-editor-title">Categories</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={closeDialog}>
          ✕
        </button>
        <p className="hint">
          {forStore ? (
            <>
              Add a category for <Name>{forStore}</Name>: it will be picked for all its payments.
            </>
          ) : (
            'Tap a category to rename it, change its icon or move it to another group. Not spending is left out of the totals.'
          )}
        </p>
      </header>
      <form
        className="category-add"
        onSubmit={event => {
          event.preventDefault();
          add();
        }}
      >
        <input
          className="icon-input"
          aria-label="Icon of the new category"
          value={icon}
          placeholder={DEFAULT_ICON}
          onChange={event => setIcon(oneIcon(event.target.value, icon))}
        />
        <input
          className="text-input"
          aria-label="Name of the new category"
          placeholder="New category, like Kids or Gifts"
          value={name}
          maxLength={40}
          autoFocus={Boolean(forStore)}
          onChange={event => setName(event.target.value)}
        />
        <button type="submit" className="button" disabled={!name.trim()}>
          Add
        </button>
      </form>
      <div className="category-list">
        {sections.map(section => (
          <section key={section.key} className="category-group" aria-label={section.title}>
            <h3 className="category-group-head">
              {section.colour && <span className="category-group-dot" style={colourStyle(section.colour)} />}
              {section.title}
              <span className="category-group-count">{section.items.length}</span>
            </h3>
            <div className="chip-grid">
              {section.items.map(category => {
                const isOpen = open === category.key;
                const shown = categories.byKey[category.key];
                return (
                  <button
                    key={category.key}
                    type="button"
                    className={`category-chip${isOpen ? ' is-current' : ''}${category.key === added ? ' is-new' : ''}`}
                    aria-expanded={isOpen}
                    style={colourStyle(section.colour ?? undefined)}
                    onClick={() => setOpen(isOpen ? null : category.key)}
                  >
                    <span aria-hidden="true">{category.icon.trim() || shown?.icon || DEFAULT_ICON}</span>
                    {category.label.trim() || shown?.label}
                  </button>
                );
              })}
            </div>
            {section.items
              .filter(category => category.key === open)
              .map(category => (
                <div key={category.key} className="category-edit" style={colourStyle(section.colour ?? undefined)}>
                  <input
                    className="icon-input"
                    aria-label={`Icon of ${category.label}`}
                    value={category.icon}
                    onChange={event => update(category.key, {icon: oneIcon(event.target.value, category.icon)})}
                  />
                  <input
                    className="text-input"
                    aria-label={`Name of ${category.label}`}
                    value={category.label}
                    maxLength={40}
                    onChange={event => update(category.key, {label: event.target.value})}
                  />
                  {LEFT_OUT.includes(category.key) ? (
                    // Money between one's accounts and ignored payments stay out of every total.
                    <p className="category-edit-note">Always left out of the totals.</p>
                  ) : (
                    <select
                      className="select"
                      aria-label={`Group of ${category.label}`}
                      value={category.spending ? (category.group ?? usualGroup(category.key)) : ''}
                      // Only spending has a group: "Not spending" takes it out of the totals.
                      onChange={event =>
                        update(
                          category.key,
                          event.target.value
                            ? {spending: true, group: event.target.value as GroupKey}
                            : {spending: false, group: null},
                        )
                      }
                    >
                      {GROUPS.map(group => (
                        <option key={group.key} value={group.key}>
                          {group.icon} {group.label}
                        </option>
                      ))}
                      <option value="">Not spending, left out of the totals</option>
                    </select>
                  )}
                  {category.custom ? (
                    <button
                      type="button"
                      className="link-button category-edit-action"
                      onClick={() => setDraft(draft.filter(item => item.key !== category.key))}
                    >
                      Delete
                    </button>
                  ) : differs(category) ? (
                    <button
                      type="button"
                      className="link-button category-edit-action"
                      onClick={() =>
                        update(
                          category.key,
                          BUILT_IN.find(item => item.key === category.key)!,
                        )
                      }
                    >
                      Reset
                    </button>
                  ) : (
                    <span className="category-edit-action" />
                  )}
                  <button type="button" className="link-button category-edit-done" onClick={() => setOpen(null)}>
                    Done
                  </button>
                </div>
              ))}
          </section>
        ))}
      </div>
      <footer className="dialog-foot">
        <button type="button" className="button is-primary" onClick={save}>
          Save
        </button>
      </footer>
    </dialog>
  );
}
