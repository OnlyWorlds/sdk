import { uuid5 } from '../v2/keyed-id';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * An element's id made from your own (since 4.279.0): the same world id and the same `key` give the same id every
 * time, so a tool that exports twice names the same elements and stores only the world's id. `key` is whatever
 * names the thing in your data and does not change with its name, such as `place:3,2` or a row's number; two
 * things of one world need two keys.
 *
 * ```ts
 * map.worldId ??= crypto.randomUUID(); // kept in your own save file
 * const id = elementIdFor(map.worldId, `place:${place.key}`);
 * ```
 *
 * A UUIDv5 of the key in the world's id, as Python's `uuid.uuid5(uuid.UUID(world_id), key)` answers. A `worldId`
 * that is no hyphenated UUID, or an empty `key`, is a TypeError.
 */
export function elementIdFor(worldId: string, key: string): string {
  if (typeof worldId !== 'string' || !UUID.test(worldId)) {
    throw new TypeError(`elementIdFor: worldId is the world's id, a UUID such as crypto.randomUUID() makes; got ${typeof worldId === 'string' ? JSON.stringify(worldId) : worldId === null ? 'null' : typeof worldId}.`);
  }
  if (typeof key !== 'string' || key === '') throw new TypeError('elementIdFor: key is a non-empty string that names one thing of your own data.');
  return uuid5(worldId, key);
}
