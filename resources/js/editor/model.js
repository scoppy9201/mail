// The editor's document model: an ordered list of slots, `{id, type, data, visibility?, repeat?, locked?}`. Every function returns a new
// list and never changes its argument, so the history can keep snapshots cheaply.

let counter = 0;

/**
 * A deep copy. The data is JSON by nature, and JSON also copies the reactive proxies a host framework may hand over
 * (Alpine and Livewire state), which structuredClone refuses.
 */
function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/** A short id, unique within the page. Ids live only in the editor and are removed when the document is exported. */
export function uid() {
    counter += 1;

    return `s${Date.now().toString(36)}${counter.toString(36)}`;
}

/** The `data` of a new slot of a schema type: every field default, and the default number of list items. */
export function defaultsFor(slotSchema) {
    const data = {};

    for (const field of slotSchema.fields) {
        if (field.type === 'items') {
            data[field.key] = Array.from({ length: field.default_items ?? 0 }, () => defaultsForFields(field.items));
        } else if (field.default !== null && field.default !== undefined) {
            data[field.key] = field.default;
        }
    }

    return data;
}

function defaultsForFields(fields) {
    const data = {};

    for (const field of fields) {
        if (field.default !== null && field.default !== undefined) {
            data[field.key] = field.default;
        }
    }

    return data;
}

export function createSlot(slotSchema) {
    return { id: uid(), type: slotSchema.type, data: defaultsFor(slotSchema) };
}

/** Turn an exported document (`{slots: [{type, data, visibility?}]}`) into editor slots with ids. */
export function fromDocument(document) {
    const slots = Array.isArray(document?.slots) ? document.slots : [];

    return slots.map((slot) => {
        const next = { id: uid(), type: slot.type, data: clone(slot.data ?? {}) };

        if (slot.visibility) {
            next.visibility = clone(slot.visibility);
        }

        if (slot.repeat) {
            next.repeat = clone(slot.repeat);
        }

        if (slot.locked === true) {
            next.locked = true;
        }

        return next;
    });
}

/** The inverse of fromDocument: drop the ids, keep everything else of the document untouched. */
export function toDocument(slots, base = {}) {
    return {
        ...base,
        slots: slots.map((slot) => {
            const out = { type: slot.type, data: clone(slot.data) };

            if (slot.visibility) {
                out.visibility = clone(slot.visibility);
            }

            if (slot.repeat) {
                out.repeat = clone(slot.repeat);
            }

            if (slot.locked === true) {
                out.locked = true;
            }

            return out;
        }),
    };
}

export function indexOfSlot(slots, id) {
    return slots.findIndex((slot) => slot.id === id);
}

/** Insert at `index` (0 is the top, `slots.length` the bottom). */
export function insertAt(slots, index, slot) {
    const at = Math.max(0, Math.min(index, slots.length));

    return [...slots.slice(0, at), slot, ...slots.slice(at)];
}

/**
 * Move a slot so that it sits where `targetIndex` pointed in the list *before* the move, which is what a drop
 * position is: "the gap before slot N". Moving to the gap right above or right below itself changes nothing.
 */
export function moveTo(slots, id, targetIndex) {
    const from = indexOfSlot(slots, id);

    if (from === -1) {
        return slots;
    }

    const without = slots.filter((slot) => slot.id !== id);
    const at = Math.max(0, Math.min(targetIndex > from ? targetIndex - 1 : targetIndex, without.length));

    return keepsLocks(slots, insertAt(without, at, slots[from]));
}

/** A move that would shift a locked slot is refused: the original list comes back. */
function keepsLocks(before, after) {
    return before.every((slot, index) => !slot.locked || after[index] === slot) ? after : before;
}

/** Move one step: -1 up, +1 down. */
export function moveBy(slots, id, step) {
    const from = indexOfSlot(slots, id);
    const to = from + step;

    if (from === -1 || to < 0 || to >= slots.length) {
        return slots;
    }

    const next = [...slots];
    [next[from], next[to]] = [next[to], next[from]];

    return keepsLocks(slots, next);
}

export function removeSlot(slots, id) {
    return slots.filter((slot) => slot.id !== id);
}

/** A copy placed right after the original, with a new id. */
export function duplicateSlot(slots, id) {
    const from = indexOfSlot(slots, id);

    if (from === -1) {
        return { slots, copy: null };
    }

    // A copy is the user's own block: it starts unlocked.
    const { locked, ...rest } = clone(slots[from]);
    const copy = { ...rest, id: uid() };

    return { slots: insertAt(slots, from + 1, copy), copy };
}

/**
 * Set a value at a path in a slot's data: `['title']`, or `['items', 1, 'title']` for a list item. An empty string,
 * null or undefined removes the key, so the slot's view falls back to its own default.
 */
export function setField(slots, id, path, value) {
    return slots.map((slot) => {
        if (slot.id !== id) {
            return slot;
        }

        const data = clone(slot.data);
        let target = data;

        for (const step of path.slice(0, -1)) {
            target = target[step] ??= {};
        }

        const last = path[path.length - 1];

        if (value === '' || value === null || value === undefined) {
            delete target[last];
        } else {
            target[last] = value;
        }

        return { ...slot, data };
    });
}

/**
 * Set or clear a slot's rule: `visibility` (`{field, operator, value}`) or `repeat` (`{each, as}`). A rule without its
 * path (`field`, `each`) is removed, so a half-filled form never reaches the compiler.
 */
export function setRule(slots, id, name, rule) {
    const required = name === 'repeat' ? 'each' : 'field';

    return slots.map((slot) => {
        if (slot.id !== id) {
            return slot;
        }

        const next = { ...slot };

        if (rule && typeof rule[required] === 'string' && rule[required].trim() !== '') {
            next[name] = clone(rule);
        } else {
            delete next[name];
        }

        return next;
    });
}

/** Lock or unlock a slot: a locked slot cannot be edited, moved or deleted in the editor. */
export function setLocked(slots, id, locked) {
    return slots.map((slot) => {
        if (slot.id !== id) {
            return slot;
        }

        const { locked: _was, ...rest } = slot;

        return locked ? { ...rest, locked: true } : rest;
    });
}

export function addItem(slots, id, key, item) {
    return slots.map((slot) => (slot.id === id ? { ...slot, data: { ...slot.data, [key]: [...(slot.data[key] ?? []), item] } } : slot));
}

export function removeItem(slots, id, key, index) {
    return slots.map((slot) => (slot.id === id ? { ...slot, data: { ...slot.data, [key]: (slot.data[key] ?? []).filter((_, i) => i !== index) } } : slot));
}

export function moveItem(slots, id, key, index, step) {
    return slots.map((slot) => {
        if (slot.id !== id) {
            return slot;
        }

        const items = [...(slot.data[key] ?? [])];
        const to = index + step;

        if (to < 0 || to >= items.length) {
            return slot;
        }

        [items[index], items[to]] = [items[to], items[index]];

        return { ...slot, data: { ...slot.data, [key]: items } };
    });
}

/**
 * Where a pointer at `y` would drop: the number of slots whose vertical middle is above `y`. `rects` are the slots'
 * `{top, bottom}` in the same coordinates as `y`, in document order.
 */
export function insertionIndex(rects, y) {
    let index = 0;

    for (const rect of rects) {
        if (y > (rect.top + rect.bottom) / 2) {
            index += 1;
        }
    }

    return index;
}

/** The y of the line that shows a drop at `index`: the top of that slot, or the bottom of the last one. */
export function dropLineY(rects, index) {
    if (rects.length === 0) {
        return 0;
    }

    return index >= rects.length ? rects[rects.length - 1].bottom : rects[index].top;
}

/**
 * The blocks of the palette for a search text, in groups: `[{key, label, blocks: [slotSchema]}]`. A block matches when
 * every word of the query is found in its label, short label, description or group name. Empty groups are left out.
 * A schema from a server that sends no groups lands in one group with no heading.
 */
export function groupBlocks(schemas, groups, query = '') {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const labelOf = new Map((groups ?? []).map((group) => [group.key, group.label]));
    const matches = (slotSchema) => {
        const text = [slotSchema.label, slotSchema.short_label, slotSchema.description, labelOf.get(slotSchema.group), slotSchema.type.replaceAll('_', ' ')].filter(Boolean).join(' ').toLowerCase();

        return words.every((word) => text.includes(word));
    };
    const found = schemas.filter(matches);

    if (!groups || groups.length === 0) {
        return found.length > 0 ? [{ key: '', label: '', blocks: found }] : [];
    }

    const known = new Set(groups.map((group) => group.key));
    const result = groups.map((group) => ({ ...group, blocks: found.filter((s) => s.group === group.key) }));
    // A block whose group the server did not list is still shown, after the others.
    const rest = found.filter((s) => !known.has(s.group));

    if (rest.length > 0) {
        result.push({ key: '', label: 'Other', blocks: rest });
    }

    return result.filter((group) => group.blocks.length > 0);
}
