import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clip, comingSoonFrom, ComingSoonShelf, ideaSection, KEEP_FOR_MS, MAX_IDEA_LENGTH, plainText, RETRY_AFTER_MS } from '../src/comingSoon.ts';

const issue = (over: Record<string, unknown> = {}) => ({
  title: 'Game: Space Snails',
  state: 'open',
  author_association: 'OWNER',
  labels: [{ name: 'ticket:new-game' }],
  body: '### The idea\n\n**Space Snails** is a _slow_ race across the [moon](https://example.com). Then more.\n\n### Players\n\n2–8',
  ...over,
});

test('keeps only the owner’s open new-game issues', () => {
  const ideas = comingSoonFrom([
    issue(),
    issue({ title: 'Game: Stranger Idea', author_association: 'NONE' }),
    issue({ title: 'Game: Contributor Idea', author_association: 'CONTRIBUTOR' }),
    issue({ title: 'Game: Member Idea', author_association: 'MEMBER' }),
    issue({ title: 'Game: Closed Idea', state: 'closed' }),
    issue({ title: 'Game: Wrong Label', labels: [{ name: 'ticket:feature' }] }),
    issue({ title: 'Game: A Pull Request', pull_request: {} }),
    'junk', null, issue({ title: 42 }),
  ], []);
  assert.deepEqual(ideas, [{ name: 'Space Snails', idea: 'Space Snails is a slow race across the moon.' }]);
  assert.deepEqual(comingSoonFrom({ message: 'Not Found' }, []), []);
});

test('leaves out the stages of a game, which are sub-issues', () => {
  const ideas = comingSoonFrom([
    issue({ title: 'Kitty Catwalk 1/3: core game', parent_issue_url: 'https://api.github.com/repos/o/r/issues/496' }),
    issue({ title: 'Game: Kitty Catwalk' }),
    issue({ title: 'Game: Null Parent', parent_issue_url: null }),
  ], []);
  assert.deepEqual(ideas.map((i) => i.name), ['Kitty Catwalk', 'Null Parent']);
});

test('leaves out games already in the arcade', () => {
  const ideas = comingSoonFrom([issue({ title: 'Game: Bonk Royale X' }), issue({ title: 'Game: laser dodge' }), issue()], ['Bonk Royale X', 'laser-dodge']);
  assert.deepEqual(ideas.map((i) => i.name), ['Space Snails']);
});

test('strips Markdown and cuts the idea to length', () => {
  assert.equal(plainText('# Hi **there** `code` ![pic](a.png) <b>bold</b> [link](http://x) - item'), 'Hi there code bold link - item');
  assert.equal(plainText('- **Dodgeball** (a working name) is *fast*, silly & fun'), 'Dodgeball (a working name) is fast, silly & fun');
  const long = 'Word '.repeat(80).trim() + '.';
  const [idea] = comingSoonFrom([issue({ body: `### The idea\n\n${long}` })], []);
  assert.ok(idea!.idea.length <= MAX_IDEA_LENGTH, idea!.idea);
  assert.ok(idea!.idea.endsWith('Word…'), idea!.idea);
  assert.equal(clip('short', 140), 'short');
  const [noSection] = comingSoonFrom([issue({ body: 'Just a **plain** body! With more.' })], []);
  assert.equal(noSection!.idea, 'Just a plain body!');
  const [noBody] = comingSoonFrom([issue({ body: null })], []);
  assert.equal(noBody!.idea, '');
});

test('finds the idea under "The idea" or "Idea"', () => {
  const under = (heading: string) =>
    comingSoonFrom([issue({ body: `Planning notes.\n\n${heading}\n\nSnails race. Slowly.\n\n## Decided\n\n- Shells` })], [])[0]!.idea;
  for (const heading of ['### The idea', '## Idea', '# IDEA', '###### the Idea', '## idea ##']) {
    assert.equal(under(heading), 'Snails race.', heading);
  }
  for (const heading of ['## Idea board', '## Other ideas', '## Ideas', '## Big idea', 'Idea']) {
    assert.equal(under(heading), 'Planning notes.', heading);
  }
  const neither = 'Snails race. Slowly.\n\n## Decided\n\n- Shells';
  assert.equal(ideaSection(neither), neither);
});

test('keeps the ideas for an hour before asking GitHub again', async () => {
  let now = 1_000;
  let asked = 0;
  const shelf = new ComingSoonShelf(async () => { asked++; return [issue()]; }, [], () => now);
  const [a, b] = await Promise.all([shelf.get(), shelf.get()]);
  assert.equal(asked, 1, 'two pages at once ask once');
  assert.deepEqual(a, b);
  assert.equal(a.ideas.length, 1);
  now += KEEP_FOR_MS - 1;
  await shelf.get();
  assert.equal(asked, 1);
  now += 1;
  await shelf.get();
  assert.equal(asked, 2);
});

test('an empty shelf when GitHub fails, and tries again a few minutes later', async () => {
  let now = 0;
  let up = false;
  let asked = 0;
  const shelf = new ComingSoonShelf(async () => {
    asked++;
    if (!up) throw new Error('offline');
    return [issue()];
  }, [], () => now);
  assert.deepEqual(await shelf.get(), { ideas: [] });
  assert.deepEqual(await shelf.get(), { ideas: [] });
  assert.equal(asked, 1, 'a failure is not retried on every page');
  up = true;
  now += RETRY_AFTER_MS;
  assert.equal((await shelf.get()).ideas.length, 1);
  assert.equal(asked, 2);
});
