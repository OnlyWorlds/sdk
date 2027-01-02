/**
 * The package's law for options objects (4.51.0 to 4.53.0 for the client, 4.64.0 for the rest):
 * every options object refuses a key it does not know by name, with a TypeError, before anything
 * is sent or done. A dropped key is never harmless: W11's `list('character', { name__icontains })`
 * read every Character, and a cleanup script deleted 99 of them (2026-10-22).
 *
 * Two tests. FENCED calls every fenced options parameter of the exported surface with
 * `{ __unknown__: 1 }` and asserts a TypeError naming the key. The surface test reads the exported
 * surface with the TypeScript checker (test/options-surface.mjs) and fails on an object parameter
 * that is in neither FENCED nor DATA: a new options parameter cannot ship without its fence and
 * its row here.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  OwV2Client, OwSignInError, TokenResource, readWorldFile, writeWorldFile, typeWord, planPhoto,
  preparePhoto, parseDate, resolveCalendar, resolveCalendarLens, buildWorldIndex, lookupWorld, renderElement, buildAskContext,
  isToEveryone, hasUnseenRecipients, readMarkOf, pendingSignInResume,
  elementAddress, resolveLens, worldGraph, openersFor, landingOf, mostLinkedOf, trailByPlace, layoutAround, unplacedAround, layoutByLinks3d, readReportLine, readReportLines, nameFinder, markdownToHtml, cardFields, familyTree, locationTies, reveal, grewFrom,
} from '../dist/index.js';
import { objectParameters } from './options-surface.mjs';

const U = { __unknown__: 1 };
const trailInput = { ground: { width: 10, height: 10 }, depth: 10, places: [{ id: 'p', type: 'location', name: 'P', pin: [1, 1] }], hangers: [] };
const calls = [];
const fetchImpl = async (url, init) => {
  calls.push(url);
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const world = new OwV2Client({ apiKey: 'ow_w_test', apiPin: '1234', fetch: fetchImpl });
const account = new OwV2Client({ apiKey: 'ow_a_test', fetch: fetchImpl });
const storage = { get: () => null, set: () => {}, remove: () => {} };
const transportCalls = [];
const tokens = new TokenResource({ request: async (...a) => { transportCalls.push(a); return {}; } });
const cfg = {
  version: 1, grain: 'day', eras: [{ name: 'Freehold Tally', abbrev: 'FT', start: 0, restart: true }],
  bundles: { months: { names: ['Sowmarch', 'Greening'], lengths: [30, 30] } },
};
const elements = [{ id: 'a', type: 'location', name: 'Eknomos' }, { id: 'c', type: 'construct', name: 'Tally', atlas_calendar: cfg }];
const index = buildWorldIndex(elements);
const worldJson = { path: 'world.json', data: new TextEncoder().encode('{"id":"w","name":"W"}') };
const drain = async (gen) => { for await (const _ of gen) { /* never */ } };

/** Each fenced options parameter (`fn#index`, as options-surface.mjs names it) and a call with the unknown key in it. */
const FENCED = {
  // The client (4.51.0 to 4.53.0), through only(): "name: unknown parameter 'k'. ... Nothing was sent."
  'new OwV2Client#0': () => new OwV2Client({ apiKey: 'ow_w_test', fetch: fetchImpl, ...U }),
  'OwV2Client.getWorld#0': () => world.getWorld(U),
  'OwV2Client.list#1': () => world.list('character', U),
  'OwV2Client.listAll#1': () => drain(world.listAll('character', U)),
  'OwV2Client.draught#1': () => world.draught('x', U),
  'OwV2Client.get#2': () => world.get('character', 'x', U),
  'OwV2Client.backlinks#2': () => world.backlinks('location', 'x', U),
  'OwV2Client.search#1': () => world.search('harbour', U),
  'OwV2Client.create#2': () => world.create('character', { name: 'A' }, U),
  'OwV2Client.patch#3': () => world.patch('character', 'x', { name: 'A' }, U),
  'OwV2Client.delete#2': () => world.delete('character', 'x', U),
  'OwV2Client.editLinks#3': () => world.editLinks('character', 'x', 'friends', { add: ['y'], ...U }),
  'OwV2Client.editLinks#4': () => world.editLinks('character', 'x', 'friends', { add: ['y'] }, U),
  'OwV2Client.bulk#1': () => world.bulk([{ type: 'character', name: 'A' }], U),
  'OwV2Client.changes#0': () => world.changes(U),
  'OwV2Client.changesAll#1': () => drain(world.changesAll(undefined, U)),
  'OwV2Client.uploadImage#1': () => world.uploadImage(new Uint8Array([1]), U),
  'OwV2Client.removeImage#1': () => world.removeImage('k', U),
  'OwV2Client.createFileTicket#2': () => world.createFileTicket('location', 'x', { name: 'a.pdf', size: 1, ...U }),
  'OwV2Client.uploadFile#3': () => world.uploadFile('location', 'x', new Uint8Array([1]), { name: 'a.pdf', ...U }),
  'OwV2Client.redeemJoin#1': () => world.redeemJoin('code', U),
  'OwV2Client.signInWithPassword#0': () => world.signInWithPassword({ email: 'a@b.c', password: 'p', tokenName: 't', ...U }),
  'OwV2Client.createWorldLink#1': () => account.createWorldLink('w', { reader: 'person', ...U }),
  'OwV2Client.createSeat#1': () => account.createSeat('w', { name: 'bot', ...U }),
  'OwV2Client.propose#2': () => world.propose('character', 'x', { fields: { name: 'B' }, evidence: 'e', ...U }),
  'OwV2Client.propose#3': () => world.propose('character', 'x', { fields: { name: 'B' }, evidence: 'e' }, U),
  'OwV2Client.listProposals#2': () => world.listProposals('character', 'x', U),
  'OwV2Client.worldProposals#0': () => world.worldProposals(U),
  'OwV2Client.worldLenses#1': () => world.worldLenses('w', U),
  'OwV2Client.declineProposal#3': () => world.declineProposal('character', 'x', 'p', U),
  'OwV2Client.mintWorldKey#1': () => account.mintWorldKey('w', U),
  'OwV2Client.madeWorldKey#2': () => account.madeWorldKey('w', 'mint-1', U),
  'OwV2Client.revokeWorldKey#2': () => account.revokeWorldKey('w', 'k', U),
  'OwV2Client.revokeAccountToken#1': () => account.revokeAccountToken('t', U),
  'OwV2Client.mintAiToken#1': () => account.mintAiToken(['ask'], U),
  'OwV2Client.createAccountWorld#0': () => account.createAccountWorld({ name: 'W', ...U }),
  'OwV2Client.reviewNewElement#2': () => world.reviewNewElement('character', 'x', { decision: 'accept', ...U }),
  'OwV2Client.signInWithOnlyWorlds#0': () => world.signInWithOnlyWorlds({ clientId: 'c', redirectUri: 'https://t.example/cb', storage, navigate: false, ...U }),
  'OwV2Client.completeSignIn#0': () => world.completeSignIn({ clientId: 'c', storage, url: 'https://t.example/cb', ...U }),
  'OwV2Client.ask#0': () => account.ask({ worldId: 'w', question: 'q', context: [], ...U }),
  'OwV2Client.sort#0': () => account.sort({ worldId: 'w', notes: [], slice: [], ...U }),
  'OwV2Client.ai#2': () => account.ai('ask', { world_id: 'w', question: 'q', context: ['x'] }, U),
  'OwV2Client.aiUses#0': () => account.aiUses(U),
  // 4.64.0: the escape hatch, and every options object outside the client's typed methods.
  'OwV2Client.request#2': () => world.request('GET', '/character/', U),
  'TokenResource.consume#0': () => tokens.consume({ amount: 1, ...U }),
  'new OwSignInError#2': () => new OwSignInError('failed', 'm', U),
  'readWorldFile#1': () => readWorldFile(writeWorldFile([worldJson], 'w'), U),
  'writeWorldFile#2': () => writeWorldFile([worldJson], 'w', U),
  'typeWord#2': () => typeWord({ x_names: { version: 1 } }, 'character', U),
  'planPhoto#1': () => planPhoto({ width: 10, height: 10, type: 'image/png' }, U),
  'preparePhoto#1': () => preparePhoto(new Blob([new Uint8Array([1])], { type: 'image/png' }), U),
  'parseDate#2': () => parseDate(cfg, '12 Sowmarch 3 FT', U),
  'resolveCalendar#2': () => resolveCalendar(elements, undefined, U),
  'resolveCalendarLens#2': () => resolveCalendarLens(elements, undefined, U), // 4.85.0: the old name, until 5.0
  'lookupWorld#2': () => lookupWorld(index, 'Eknomos', U),
  'renderElement#2': () => renderElement(elements[0], index, U),
  'markdownToHtml#1': () => markdownToHtml('**a**', U), // 4.257.0: a misspelt owLink would draw no element link
  // 4.258.0: the card's input is data with a closed set of keys: a misspelt `calendar` would draw dates with none.
  'cardFields#0': () => cardFields({ type: 'character', body: {}, held: () => null, names: null, calendar: null, unit: null, ...U }),
  'buildAskContext#2': () => buildAskContext(elements, index, U),
  'isToEveryone#1': () => isToEveryone({ characters: [] }, U),
  'hasUnseenRecipients#1': () => hasUnseenRecipients({ characters: [] }, U),
  'readMarkOf#3': () => readMarkOf([], 'c', null, U),
  // The address is data with a closed set of keys: a misspelt `world` would write an address inside a world.
  'elementAddress#0': () => elementAddress({ form: 'text', world: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f', ...U }),
  'resolveLens#3': () => resolveLens({ elements: [] }, { type: 'construct', supertype: 'Lens', name: 'L' }, { rung: 'owner' }, U),
  'worldGraph#2': () => worldGraph({ elements: [] }, { rung: 'owner' }, U),
  'landingOf#1': () => landingOf({ nodes: [], edges: [] }, U),
  'mostLinkedOf#1': () => mostLinkedOf({ nodes: [], edges: [] }, U),
  'reveal#1': () => reveal([], U), // a misspelt `hidden` would leave the hidden chapters out without a word
  'grewFrom#2': () => grewFrom({}, [], U), // a misspelt `hidden` would leave the hidden seeds out without a word
  'locationTies#2': () => locationTies({}, [], U), // a misspelt `hidden` would leave the hidden ties out without a word
  'familyTree#1': () => familyTree([], U), // a misspelt `hidden` would leave the hidden ties out without a word
  'nameFinder#1': () => nameFinder([{ id: 'k', name: 'Kira' }], { case: 'exact', ...U }),
  // 4.135.0: a layout method's input, its settings and its places, fenced at every level.
  'trailByPlace#0': () => trailByPlace({ ...trailInput, ...U }),
  'pendingSignInResume#0': () => pendingSignInResume({ clientId: 'c', storage, ...U }),
  'layoutAround#2': () => layoutAround({ nodes: [{ id: 'a', type: 'character' }], edges: [] }, 'a', U),
  'unplacedAround#3': () => unplacedAround({ nodes: [{ id: 'a', type: 'character' }], edges: [] }, 'a', [], U),
  'layoutByLinks3d#2': () => layoutByLinks3d({ nodes: [{ id: 'a', type: 'character' }], edges: [] }, null, U),
  'readReportLine#1': () => readReportLine('x', U),
  'readReportLines#1': () => readReportLines('x', U),
  // The Open with rows: the address as elementAddress fences it, and the surface's five keys.
  'openersFor#2': () => openersFor([], 'world', { form: 'human', world: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f', ...U }, { audience: 'member' }),
  'openersFor#3': () => openersFor([], 'world', { form: 'human', world: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f' }, { audience: 'member', ...U }),
  'openersFor#4': () => openersFor([], 'world', { form: 'human', world: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f' }, { audience: 'member' }, { ...U }),
};

/** The object parameters that are not options: data a caller hands over, by nature open or required. */
const DATA = {
  'new TokenResource#0': 'the transport (a client), not settings',
  'OwV2Client.ai#1': 'the use body, sent to the server as given (the server names an unknown key)',
  'new OwKindError#2': 'an OwKindFault, as kindFaults names it: the refused value, not settings',
};
for (const fn of ['absYearForEraYear', 'absoluteYear', 'approxYearLength', 'breakdownStep', 'displayYear', 'eraForStep',
  'formatDuration', 'formatMidLabel', 'formatStep', 'formatYearLabel', 'intercalaryInYear', 'monthStartSteps', 'parseDate',
  'validateCalendarConfig', 'weekdayForStep', 'yearLength', 'yearStartStep']) {
  DATA[`${fn}#0`] = 'a CalendarConfig: the calendar itself';
}
DATA['intercalaryInYear#1'] = 'a CalendarIntercalary: one entry of the calendar';
Object.assign(DATA, {
  'absYearForEraYear#1': 'a CalendarEra of the config',
  'displayYear#2': 'a CalendarEra of the config',
  'weekdayForStep#2': 'a step\'s position, computed by the kernel',
  'compareInstants#0': 'an OwInstant from instantOf (or null)',
  'compareInstants#1': 'an OwInstant from instantOf (or null)',
  'buildAskContext#1': 'the world index',
  'lookupWorld#0': 'the world index',
  'renderElement#1': 'the world index',
  'isKnownOf#0': 'an element',
  'isRoomElement#0': 'an element',
  'isParseError#0': 'parseDate\'s answer',
  'planPhoto#0': 'the picture\'s size and type',
  'draughtText#0': 'a draught body, as draught() returns it',
  'resolveLens#0': 'the world snapshot: its elements, hidden ids and members',
  'resolveLens#2': 'the reader: its rung, Character and slice',
  'worldGraph#0': 'the world snapshot, as resolveLens takes it',
  'worldGraph#1': 'the reader, as resolveLens takes it',
  'degreeOf#0': 'the graph worldGraph answered',
  'outDegreeOf#0': 'the graph worldGraph answered',
  'landingOf#0': 'the graph worldGraph answered',
  'mostLinkedOf#0': 'the graph worldGraph answered',
  'layoutByKind#0': 'the graph worldGraph answered',
  'layoutAround#0': 'the graph worldGraph answered',
  'unplacedByKind#0': 'the graph worldGraph answered',
  'unplacedAround#0': 'the graph worldGraph answered',
  'layoutByLinks3d#0': 'the graph worldGraph answered',
  'unplacedByLinks3d#0': 'the graph worldGraph answered',
  'charterOf#0': 'the world snapshot, as resolveLens takes it, and whether it is open',
  'charterOf#1': 'the reader, as resolveLens takes it',
  'strandOf#0': 'the world snapshot, as resolveLens takes it, with its x_strand and whether it is open',
  'strandOf#1': 'the reader, as resolveLens takes it',
  'domainsOf#0': 'the world snapshot, as charterOf takes it',
  'domainsOf#1': 'the reader, as charterOf takes it',
  'designPartsOf#0': 'the world snapshot, as charterOf takes it',
  'designPartsOf#1': 'the reader, as charterOf takes it',
  'askerOf#1': 'the world the work item sits in: its Characters and other ids',
  'workOf#1': 'the world the work items sit in: its Characters and other ids',
  'workOf#2': 'the source world, in the same shape',
  'doorWhere#0': 'an entry of doorsOf, as doorsOf gives it',
});

/** Run a call that may throw, return a promise, or return an iterator; hand back what it threw. */
async function refusal(call) {
  try {
    await call();
  } catch (err) {
    return err;
  }
  return undefined;
}

test('every fenced options parameter refuses { __unknown__: 1 } with a TypeError naming the key, before anything is sent or done (4.64.0)', async () => {
  for (const [name, call] of Object.entries(FENCED)) {
    const err = await refusal(call);
    const fn = name.replace(/^new /, '').replace(/#\d+$/, '').replace(/^OwV2Client\.|^TokenResource\./, '');
    assert.ok(err instanceof TypeError, `${name}: expected a TypeError, got ${err === undefined ? 'no error' : err}`);
    assert.ok(err.message.startsWith(`${fn}: unknown `) || err.message.startsWith(`new ${fn}: unknown `), `${name}: the message names the function: ${err.message}`);
    assert.match(err.message, /'__unknown__'/, `${name}: the message names the key`);
    assert.match(err.message, /The keys are /, `${name}: the message names the keys it takes`);
    if (!name.startsWith('OwV2Client.') && !name.startsWith('new OwV2Client') && !name.startsWith('TokenResource.')) {
      assert.doesNotMatch(err.message, /Nothing was sent/, `${name}: sends nothing, so does not say so`);
    }
  }
  assert.equal(calls.length, 0, 'nothing was sent');
  assert.equal(transportCalls.length, 0, 'nothing was sent through the token transport');
});

test('the fenced calls work without the unknown key: a refusal is the key, not the call', async () => {
  const { __unknown__: _, ...none } = U;
  assert.equal(typeWord({ x_names: { version: 1, types: { character: { one: 'Employee' } } } }, 'character', none), 'Employee');
  assert.equal(parseDate(cfg, '12 Sowmarch 3 FT', { now: 0 }).error, undefined);
  assert.equal(trailByPlace(trailInput).pins.length, 1);
  assert.equal(layoutAround({ nodes: [{ id: 'a', type: 'character' }], edges: [] }, 'a', { steps: 2 }).points.length, 1);
  const lone = layoutByLinks3d({ nodes: [{ id: 'a', type: 'character' }], edges: [] }, null, { held: null, heldUnit: null });
  assert.equal(lone.ids.length, 0); // a lone node: answered, not placed
  assert.equal(lone.unplaced.length, 1);
  assert.equal(resolveCalendar(elements, undefined, { fallbackToOnly: true })?.id, 'c');
  assert.equal(lookupWorld(index, 'Eknomos', { limit: 1 }).length, 1);
  assert.match(renderElement(elements[0], index, { descMax: 10 }), /Eknomos/);
  assert.equal(markdownToHtml('**a**', { breaks: true }), markdownToHtml('**a**'));
  assert.equal(buildAskContext(elements, index, { includeRoom: false }).kept.length, 2);
  assert.equal(planPhoto({ width: 10, height: 10, type: 'image/png' }, { maxSide: 5 }).width, 5);
  assert.equal(readWorldFile(writeWorldFile([worldJson], 'w'), { maxBytes: 1e6 }).worldId, 'w');
  assert.equal(new OwSignInError('failed', 'm', { status: 500 }).status, 500);
  assert.deepEqual(resolveLens({ elements: [] }, { type: 'construct', supertype: 'Lens', name: 'L' }, { rung: 'owner' }, { asOf: 1, clock: '2026-10-27T12:00:00Z' }).cut, {});
  assert.deepEqual(worldGraph({ elements: [] }, { rung: 'owner' }, { lens: null, asOf: 1, clock: '2026-10-27T12:00:00Z', rooms: true, hidden: true, proposed: true, mapSpace: true }).nodes, []);
  assert.equal(landingOf({ nodes: [], edges: [] }, { heads: 1, hops: 1, size: 1 }).size, 1);
  assert.equal(mostLinkedOf({ nodes: [], edges: [] }, { perType: 1 }).per_type, 1);
  assert.equal(openersFor([], 'world', { form: 'human', world: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f' }, { tool: null, audience: 'member', signedIn: null, browser: true, phone: false }).length, 1);
});

test('every exported object parameter is fenced or named as data (a static read of src/index.ts with the TypeScript checker)', () => {
  const surface = objectParameters();
  const known = new Set([...Object.keys(FENCED), ...Object.keys(DATA)]);
  const unheld = surface.filter((p) => !known.has(p));
  assert.deepEqual(unheld, [], `object parameters in neither FENCED nor DATA (fence an options object, then add its call to FENCED; or name it data): ${unheld.join(', ')}`);
  const stale = [...known].filter((p) => !surface.includes(p));
  assert.deepEqual(stale, [], `rows for parameters the surface no longer has: ${stale.join(', ')}`);
  for (const p of Object.keys(FENCED)) assert.ok(!(p in DATA), `${p} is both fenced and data`);
});
