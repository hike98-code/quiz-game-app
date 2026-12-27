// spec: 미취학 놀이 — 그림 짝 맞추기 · 나는 누구일까요? (Preschool Play, PC 전용)
// seed: tests/seed.spec.ts

import { test, expect } from '@playwright/test';

test.describe('미취학 놀이 (Preschool Play)', () => {
  test.use({ viewport: { width: 1366, height: 633 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      for (const key of ['quiz_game_history', 'quiz_player_stats', 'quiz_leaderboard', 'quiz_play_best']) localStorage.removeItem(key);
    });
  });

  async function openModes(page: any, profileIndex = 0) {
    await page.goto('/');
    await page.getByRole('button', { name: '✏️ 퀴즈 시작하기' }).click();
    await page.locator('.profile-card').nth(profileIndex).click();
    await page.locator('#btn-profile-next').click();
    await expect(page.locator('.mode-card[data-id="all"]')).toBeVisible();
  }
  async function startPlay(page: any, mode: 'memory' | 'whoami' | 'listen' | 'sort', chips: string[] = []) {
    await openModes(page);
    await page.locator(`.mode-card[data-id="${mode}"]`).click();
    for (const chip of chips) await page.locator('.play-chip', { hasText: chip }).click();
    await page.getByRole('button', { name: '▶ 시작하기' }).click();
  }
  const cardNames = (page: any): Promise<string[]> => page.evaluate(() => eval('memoryState.cards.map(c => c.name)'));
  const card = (page: any, i: number) => page.locator('.mem-card').nth(i);
  const answerIndex = (page: any): Promise<number> =>
    page.evaluate(() => eval('(() => { const q = whoState.questions[whoState.index]; return q.options.indexOf(q.item); })()'));

  test('TC-96: 놀이 모드는 미취학 프로필의 PC 화면에서만 표시', async ({ page }) => {
    // 1. PC 화면에서 미취학아동 모드 선택 화면을 연다
    await openModes(page);
    // expect: 기존 3개 모드와 함께 놀이 4개가 보인다
    await expect(page.locator('.mode-card:visible')).toHaveCount(7);
    // expect: 첫 줄에 기존 모드 3개, 둘째 줄에 놀이 4개가 놓인다
    const rows = await page.locator('.mode-card').evaluateAll((els: any[]) => els.map(e => [e.dataset.id, Math.round(e.getBoundingClientRect().top)]));
    const inRow = (top: any) => rows.filter((r: any) => r[1] === top).map((r: any) => r[0]);
    expect(inRow(rows[0][1])).toEqual(['all', 'category', 'speed']);
    expect(inRow(rows[3][1])).toEqual(['memory', 'whoami', 'listen', 'sort']);
    expect(rows[3][1]).toBeGreaterThan(rows[0][1] as number);
    await page.locator('.mode-card[data-id="memory"]').click();
    await expect(page.locator('#play-section')).toBeVisible();

    // 2. 화면을 휴대폰 크기로 줄인다
    await page.setViewportSize({ width: 390, height: 844 });
    // expect: 놀이 카드와 설정이 보이지 않고, 시작을 눌러도 놀이가 열리지 않는다
    await expect(page.locator('.mode-card:visible')).toHaveCount(3);
    await expect(page.locator('#play-section')).toBeHidden();
    await page.evaluate(() => (window as any).startGame());
    await expect(page.locator('#category-screen')).toBeVisible();

    // 3. PC 화면에서 다른 프로필을 연다
    await page.setViewportSize({ width: 1366, height: 633 });
    for (const profile of [1, 2, 3]) {
      await openModes(page, profile);
      // expect: 놀이 카드가 없다
      await expect(page.locator('.play-card')).toHaveCount(0);
    }
  });

  test('TC-97: 짝 맞추기 - 혼자 모든 짝을 찾으면 별과 최고 기록 저장', async ({ page }) => {
    // 읽어 주는 말을 기록한다
    await page.addInitScript(() => {
      const w = window as any;
      w.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        speak: (u: any) => w.__spoken.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {},
      } });
      // 효과음으로 울린 음의 높이를 기록한다
      w.__notes = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when?: number) { w.__notes.push(Math.round(this.frequency.value)); return start.call(this, when); };
    });

    // 1. 피터팬 이야기 · 보통 12장 · 혼자로 시작한다
    await startPlay(page, 'memory', ['피터팬 이야기', '보통 12장']);
    // expect: 카드 12장이 모두 뒤집혀 있고 그림이 미리 노출되지 않는다
    await expect(page.locator('.mem-card')).toHaveCount(12);
    await expect(page.locator('.mem-front svg')).toHaveCount(0);

    // 2. 모든 짝을 한 번에 찾는다
    const names = await cardNames(page);
    for (const name of new Set(names)) {
      await card(page, names.indexOf(name)).click();
      await card(page, names.lastIndexOf(name)).click();
    }

    // expect: 별 3개와 최고 기록 안내가 나온다
    await expect(page.locator('#play-result-screen')).toBeVisible();
    await expect(page.getByRole('img', { name: '별 3개 중 3개' })).toBeVisible();
    await expect(page.getByText('6번 만에 6쌍을 찾았어요.')).toBeVisible();
    await expect(page.getByText('🏆 최고 기록이에요!')).toBeVisible();

    // expect: 짝을 찾을 때마다 말 없이 '딩동댕'(미·솔·도) 효과음만 난다
    expect(await page.evaluate(() => (window as any).__notes)).toEqual(Array(6).fill([659, 784, 1047]).flat());

    // expect: 읽는 말은 시작 안내와 결과뿐이고, '작'처럼 들리는 '짝'은 쓰지 않는다
    const spoken: string[] = await page.evaluate(() => (window as any).__spoken);
    expect(spoken).toEqual(['같은 그림 두 장을 찾아보세요!', '같은 그림을 모두 찾았어요! 정말 잘했어요! 최고 기록이에요!']);

    // expect: 놀이 기록만 저장되고 퀴즈 이력·통계·순위에는 섞이지 않는다
    const saved = await page.evaluate(() => ({
      play: JSON.parse(localStorage.getItem('quiz_play_best')!),
      others: ['quiz_game_history', 'quiz_player_stats', 'quiz_leaderboard'].map(k => localStorage.getItem(k)),
    }));
    expect(saved.play).toEqual({ 'memory-normal': { stars: 3, value: 6 } });
    expect(saved.others).toEqual([null, null, null]);

    // 3. '한 번 더'를 누른다
    await page.getByRole('button', { name: '🔄 한 번 더' }).click();
    // expect: 같은 설정으로 새 판이 시작된다
    await expect(page.locator('.mem-card')).toHaveCount(12);
    await expect(page.locator('.mem-card.open')).toHaveCount(0);
  });

  test('TC-98: 짝 맞추기 - 둘이 할 때 틀리면 차례가 바뀌고 맞히면 한 번 더', async ({ page }) => {
    await startPlay(page, 'memory', ['둘이 번갈아']);
    const names = await cardNames(page);
    const turn = page.locator('.play-pill.turn');
    await expect(turn).toContainText('토끼');

    // 1. 서로 다른 카드 두 장을 뒤집는다
    const other = names.findIndex(n => n !== names[0]);
    await card(page, 0).click();
    await card(page, other).click();
    await expect(page.locator('.mem-card.open')).toHaveCount(2);
    // expect: 보여 주는 동안 다른 카드는 뒤집히지 않는다
    await page.evaluate(i => eval(`flipCard(${i})`), names.findIndex((_, i) => i !== 0 && i !== other));
    await expect(page.locator('.mem-card.open')).toHaveCount(2);
    // expect: 잠시 뒤 다시 뒤집히고 곰 차례가 된다
    await expect(page.locator('.mem-card.open')).toHaveCount(0);
    await expect(turn).toContainText('곰');

    // 2. 곰이 짝을 맞힌다
    await card(page, 0).click();
    await card(page, names.lastIndexOf(names[0])).click();
    // expect: 카드가 열린 채 남고, 곰이 1쌍을 얻고 계속 곰 차례다
    await expect(page.locator('.mem-card.matched')).toHaveCount(2);
    await expect(turn).toContainText('곰 1쌍');

    // 3. 나머지 짝도 곰이 모두 찾는다
    for (const name of new Set(names.filter(n => n !== names[0]))) {
      await card(page, names.indexOf(name)).click();
      await card(page, names.lastIndexOf(name)).click();
    }
    // expect: 이긴 쪽을 알려 주고, 둘이 한 판은 최고 기록에 저장하지 않는다
    await expect(page.getByRole('heading', { name: '🐻 곰 이겼어요!' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('quiz_play_best'))).toBeNull();
  });

  test('TC-102: 짝 맞추기 - 24장·32장은 고른 주제 그림을 모두 넣고 다른 주제로 채우기', async ({ page }) => {
    for (const [chip, count] of [['도전 24장', 24], ['최강 32장', 32]] as const) {
      // 1. 인어공주 이야기와 큰 카드 수를 고른다
      await openModes(page);
      await page.locator('.mode-card[data-id="memory"]').click();
      await page.locator('.play-chip', { hasText: '인어공주 이야기' }).click();
      await expect(page.locator('.play-note')).toHaveCount(0);
      await page.locator('.play-chip', { hasText: chip }).click();
      // expect: 다른 주제 그림이 함께 나온다고 안내한다
      await expect(page.locator('.play-note')).toBeVisible();

      // 2. 시작한다
      await page.getByRole('button', { name: '▶ 시작하기' }).click();
      // expect: 모든 그림이 정확히 두 장씩 있고, 고른 주제의 그림 8종이 모두 들어 있다
      await expect(page.locator('.mem-card')).toHaveCount(count);
      const names = await cardNames(page);
      const kinds = [...new Set(names)];
      expect(kinds).toHaveLength(count / 2);
      expect(kinds.every(k => names.filter(n => n === k).length === 2)).toBe(true);
      const theme: string[] = await page.evaluate(() => eval("MEMORY_THEMES.find(t => t.id === 'ocean').cards.map(c => c[0])"));
      expect(theme.every(n => kinds.includes(n))).toBe(true);
    }

    // 3. 32장의 짝을 모두 찾는다
    const names = await cardNames(page);
    for (const name of new Set(names)) {
      await card(page, names.indexOf(name)).click();
      await card(page, names.lastIndexOf(name)).click();
    }
    // expect: 32장 기록이 따로 저장된다
    await expect(page.getByText('16번 만에 16쌍을 찾았어요.')).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('quiz_play_best')!))).toEqual({ 'memory-master': { stars: 3, value: 16 } });
  });

  test('TC-99: 나는 누구일까요? - 힌트가 늘수록 별이 줄고 10문제를 풀면 결과 표시', async ({ page }) => {
    // 1. 바다 생물 주제로 시작한다
    await startPlay(page, 'whoami', ['바다 생물']);
    // expect: 보기 8개와 첫 번째 힌트만 보인다
    await expect(page.locator('.who-opt')).toHaveCount(8);
    await expect(page.locator('#who-clues li.closed')).toHaveCount(3);
    await expect(page.locator('#who-next')).toBeHidden();

    // 2. 첫 힌트만 듣고 맞힌다
    await page.locator('.who-opt').nth(await answerIndex(page)).click();
    // expect: 별 3개를 받는다
    await expect(page.locator('#who-stars')).toHaveText('⭐ 3개');
    await expect(page.locator('#who-msg')).toContainText('정답이에요!');
    await page.locator('#who-next').click();

    // 3. 두 번째 문제에서 틀린 그림을 고른다
    const right = await answerIndex(page);
    const wrong = page.locator('.who-opt').nth((right + 1) % 8);
    await wrong.click();
    // expect: 그 그림은 다시 고를 수 없고 다음 힌트가 열린다
    await expect(wrong).toBeDisabled();
    await expect(page.locator('#who-clues li.closed')).toHaveCount(2);

    // 4. 힌트를 끝까지 연 뒤 맞힌다
    await page.locator('#who-more').click();
    await page.locator('#who-more').click();
    await expect(page.locator('#who-more')).toBeDisabled();
    await page.locator('.who-opt').nth(right).click();
    // expect: 별은 최소 1개를 받는다
    await expect(page.locator('#who-stars')).toHaveText('⭐ 4개');
    await page.locator('#who-next').click();

    // 5. 나머지 8문제를 첫 힌트에 맞힌다
    for (let i = 0; i < 8; i++) {
      await expect(page.locator('#who-progress')).toHaveText(`${i + 3} / 10`);
      await page.locator('.who-opt').nth(await answerIndex(page)).click();
      await page.locator('#who-next').click();
    }
    // expect: 모은 별과 결과가 표시되고 최고 기록이 저장된다
    await expect(page.getByText('별을 30개 중에서 28개 모았어요.')).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('quiz_play_best')!)))
      .toEqual({ 'whoami-sea': { stars: 3, value: 28 } });
  });

  // 듣고 찾기: 지금 문제의 정답 위치(들은 차례)와 오답 위치
  const listenTiles = (page: any): Promise<{ right: number[]; wrong: number[] }> => page.evaluate(() => eval(`(() => {
    const q = listenState.questions[listenState.index];
    const right = q.targets.map(t => q.tiles.indexOf(t));
    return { right, wrong: q.tiles.map((_, i) => i).filter(i => !right.includes(i)) };
  })()`));
  const tile = (page: any, i: number) => page.locator('.listen-tile').nth(i);

  test('TC-103: 듣고 찾기 - 이름을 숨기고, 틀리면 다시 들려주며, 10문제를 풀면 결과 저장', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        speak: (u: any) => w.__spoken.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {},
      } });
    });
    const spoken = (): Promise<string[]> => page.evaluate(() => (window as any).__spoken);

    // 1. 동물 · 쉬움으로 시작한다
    await startPlay(page, 'listen', ['동물', '쉬움']);
    // expect: 그림 6개가 이름 없이 보이고, 찾을 그림을 말로 들려준다
    await expect(page.locator('.listen-tile')).toHaveCount(6);
    await expect(page.locator('.listen-name')).toHaveText(['', '', '', '', '', '']);
    const target: string = await page.evaluate(() => eval('listenState.questions[0].targets[0][0]'));
    const first = (await spoken()).at(-1)!;
    expect(first).toMatch(new RegExp(`^${target}[을를] 찾아보세요!$`));

    // 2. '글자 보기'를 눌렀다가 다시 누른다
    await page.getByRole('button', { name: '🔤 글자 보기' }).click();
    await expect(page.locator('#listen-msg')).toHaveText(first);
    await page.getByRole('button', { name: '🔤 글자 보기' }).click();
    await expect(page.locator('#listen-msg')).not.toContainText(target);

    // 3. 틀린 그림을 누른다
    let t = await listenTiles(page);
    await tile(page, t.wrong[0]).click();
    // expect: 그 그림은 다시 누를 수 없고 문제를 다시 들려준다
    await expect(tile(page, t.wrong[0])).toBeDisabled();
    await expect(page.locator('#listen-misses')).toHaveText('틀린 횟수 1번');
    expect((await spoken()).at(-1)).toBe(`다시 들어 보세요. ${first}`);

    // 4. 10문제를 모두 찾는다
    for (let i = 0; i < 10; i++) {
      await expect(page.locator('#listen-progress')).toHaveText(`${i + 1} / 10`);
      t = await listenTiles(page);
      await tile(page, t.right[0]).click();
      // expect: 찾은 그림에는 이름이 나타난다
      await expect(page.locator('.listen-tile.found .listen-name')).toBeVisible();
      if (i < 9) await page.evaluate(() => eval('clearTimeout(playTimer); listenState.index++; renderListen()'));
    }
    // expect: 별과 최고 기록이 나오고 놀이 기록에만 저장된다
    await expect(page.getByText('10문제를 푸는 동안 1번 틀렸어요.')).toBeVisible();
    await expect(page.getByRole('img', { name: '별 3개 중 3개' })).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('quiz_play_best'), localStorage.getItem('quiz_game_history')]))
      .toEqual([JSON.stringify({ 'listen-easy': { stars: 3, value: 1 } }), null]);
  });

  test('TC-104: 듣고 찾기 - 어려움은 들은 차례대로 눌러야 한다', async ({ page }) => {
    await startPlay(page, 'listen', ['어려움']);
    await expect(page.locator('.listen-tile')).toHaveCount(18);
    const { right } = await listenTiles(page);

    // 1. 두 번째로 들은 그림을 먼저 누른다
    await tile(page, right[1]).click();
    // expect: 차례가 다르다고 알려 주고, 그림은 다시 누를 수 있다
    await expect(page.locator('#listen-msg')).toContainText('차례가 달라요');
    await expect(tile(page, right[1])).toBeEnabled();
    await expect(page.locator('.listen-slot.done')).toHaveCount(0);

    // 2. 차례대로 세 개를 누른다
    for (const i of right) await tile(page, i).click();
    // expect: 세 칸이 모두 채워지고 저절로 다음 문제로 넘어간다
    await expect(page.locator('.listen-slot.done')).toHaveCount(3);
    await expect(page.locator('#listen-progress')).toHaveText('2 / 10');
  });

  test('TC-105: 듣고 찾기 - 모든 주제와 난이도에서 그림 수가 맞고 헷갈리는 그림이 함께 나오지 않는다', async ({ page }) => {
    const bad: string[] = await page.evaluate(() => eval(`(() => {
      const bad = [];
      gameState.profile = 'preschool';
      for (const topic of ['all', ...WHO_TOPICS.map(t => t.id)]) for (const level of LISTEN_LEVELS) for (let n = 0; n < 15; n++) {
        Object.assign(playSetup, { topic, level: level.id });
        initListen();
        const own = topic === 'all' ? null : WHO_TOPICS.find(t => t.id === topic).items;
        listenState.questions.forEach((q, i) => {
          const at = topic + ' ' + level.id + ' ' + (i + 1), names = q.tiles.map(t => t[0]);
          if (names.length !== level.rounds[i]) bad.push(at + ' 그림 수 ' + names.length);
          if (new Set(names).size !== names.length) bad.push(at + ' 같은 그림');
          if (q.targets.length !== level.targets || !q.targets.every(t => q.tiles.includes(t))) bad.push(at + ' 정답 없음');
          if (own && !q.targets.every(t => own.includes(t))) bad.push(at + ' 다른 주제 정답');
          names.forEach((a, x) => names.slice(x + 1).forEach(b => { if (clashes(a, b)) bad.push(at + ' ' + a + '/' + b); }));
        });
      }
      const known = new Set(WHO_TOPICS.flatMap(t => t.items.map(i => i[0])));
      LISTEN_CLASH.flat().forEach(n => { if (!known.has(n)) bad.push('없는 이름 ' + n); });
      stopSpeech();
      return [...new Set(bad)].slice(0, 20);
    })()`));
    expect(bad).toEqual([]);
  });

  test('TC-106: 끼리끼리 모으기 - 틀리면 도움말을 들려주고, 모두 담으면 결과 저장', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        speak: (u: any) => w.__spoken.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {},
      } });
    });
    const spoken = (): Promise<string[]> => page.evaluate(() => (window as any).__spoken);
    const now = (): Promise<{ name: string; basket: number }> => page.evaluate(() => eval('sortState.queue[sortState.index]'));
    const basket = (i: number) => page.locator('.sort-basket').nth(i);

    // 1. 쉬움 · 동물이 사는 곳으로 시작한다
    await startPlay(page, 'sort', ['쉬움', '동물이 사는 곳']);
    // expect: 바구니 2개가 보이고 묻는 말과 바구니 이름, 그림 이름을 읽어 준다
    await expect(page.locator('.sort-basket')).toHaveCount(2);
    let item = await now();
    expect((await spoken()).at(-1)).toBe(`어디에 살까요? 바다, 땅. ${item.name}!`);

    // 2. 틀린 바구니를 누른다
    await basket(1 - item.basket).click();
    // expect: 그 바구니는 잠기고, 도움말이 나오며, 그림은 그대로 남는다
    await expect(basket(1 - item.basket)).toBeDisabled();
    await expect(page.locator('#sort-misses')).toHaveText('틀린 횟수 1번');
    const tip = item.basket === 0 ? '짠물 속에서 살아요.' : '물속에서는 살 수 없어요.';
    await expect(page.locator('#sort-msg')).toContainText(tip);
    expect((await spoken()).at(-1)).toMatch(new RegExp(`^${item.name}[은는] ${tip}$`));
    await expect(page.locator('#sort-progress')).toHaveText('1 / 8');

    // 3. 8개를 모두 알맞은 바구니에 담는다
    for (let i = 0; i < 8; i++) {
      await expect(page.locator('#sort-progress')).toHaveText(`${i + 1} / 8`);
      item = await now();
      await expect(page.locator('.sort-name')).toHaveText(item.name);
      await basket(item.basket).click();
      // expect: 담은 그림이 바구니에 쌓인다
      await expect(page.locator('.sort-slots .opt-img')).toHaveCount(i + 1);
    }
    // expect: 별과 최고 기록이 나오고 놀이 기록에만 저장된다
    await expect(page.getByText('8개를 담는 동안 1번 틀렸어요.')).toBeVisible();
    await expect(page.getByRole('img', { name: '별 3개 중 3개' })).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('quiz_play_best'), localStorage.getItem('quiz_game_history')]))
      .toEqual([JSON.stringify({ 'sort-home': { stars: 3, value: 1 } }), null]);
  });

  test('TC-107: 끼리끼리 모으기 - 난이도를 바꾸면 주제와 바구니 수가 바뀐다', async ({ page }) => {
    for (const [chip, baskets] of [['쉬움', 2], ['보통', 3], ['어려움', 4]] as const) {
      // 1. 난이도만 고르고 시작한다
      await openModes(page);
      await page.locator('.mode-card[data-id="sort"]').click();
      await page.locator('.play-chip', { hasText: chip }).click();
      // expect: 주제 3개 중 첫 번째가 골라져 있다
      const themes = page.locator('.play-chip[data-key="sort"]');
      await expect(themes).toHaveCount(3);
      await expect(themes.first()).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: '▶ 시작하기' }).click();
      // expect: 바구니 수와 그림 수가 난이도에 맞는다
      await expect(page.locator('.sort-basket')).toHaveCount(baskets);
      await expect(page.locator('#sort-progress')).toHaveText(`1 / ${baskets * 4}`);
    }
  });

  test('TC-108: 끼리끼리 모으기 - 주제 데이터 검사', async ({ page }) => {
    const bad: string[] = await page.evaluate(() => eval(`(() => {
      const bad = [], count = { easy: 2, normal: 3, hard: 4 };
      if (new Set(SORT_THEMES.map(t => t.id)).size !== SORT_THEMES.length) bad.push('주제 id 중복');
      for (const t of SORT_THEMES) {
        if (t.baskets.length !== count[t.level]) bad.push(t.id + ' 바구니 수');
        const items = t.baskets.flatMap(b => b.items);
        if (new Set(items.map(i => i[0])).size !== items.length) bad.push(t.id + ' 이름 중복');
        const imgs = [...items.map(i => i[1]), ...t.baskets.map(b => b.icon)];
        if (new Set(imgs).size !== imgs.length) bad.push(t.id + ' 그림 중복');
        for (const b of t.baskets) {
          if (b.items.length < SORT_PER_BASKET) bad.push(t.id + ' ' + b.label + ' 그림 부족');
          if (!b.tip || b.tip.includes(b.label)) bad.push(t.id + ' ' + b.label + ' 도움말');
        }
        for (const [name, img] of items) if (img.startsWith('svg:') && !OPTION_SVGS[img.slice(4)]) bad.push(name + ' 그림 없음');
      }
      return bad;
    })()`));
    // expect: 바구니마다 그림이 4개 이상이고, 주제 안에서 이름·그림이 겹치지 않으며, 도움말에 바구니 이름이 없다
    expect(bad).toEqual([]);
  });

  test('TC-100: 놀이 데이터 검사 - 카드 그림과 힌트', async ({ page }) => {
    const bad: string[] = await page.evaluate(() => eval(`(() => {
      const bad = [];
      for (const t of MEMORY_THEMES) if (t.cards.length < 8) bad.push(t.id + ' 카드 부족');
      const names = MEMORY_THEMES.flatMap(t => t.cards.map(c => c[0]));
      if (new Set(names).size !== names.length) bad.push('카드 이름 중복');
      for (const t of WHO_TOPICS) {
        if (t.items.length < WHO_ROUND) bad.push(t.id + ' 대상 부족');
        if (new Set(t.items.map(i => i[1])).size !== t.items.length) bad.push(t.id + ' 이미지 중복');
        if (new Set(t.items.map(i => i[2])).size !== t.items.length) bad.push(t.id + ' 첫 힌트 중복');
        if (new Set(t.items.map(i => i[5])).size !== t.items.length) bad.push(t.id + ' 마지막 힌트 중복');
        for (const [name, img, ...clues] of t.items) {
          if (clues.length !== 4) bad.push(name + ' 힌트 수');
          if (clues.some(c => c.includes(name))) bad.push(name + ' 정답 노출');
          if (img.startsWith('svg:') && !OPTION_SVGS[img.slice(4)]) bad.push(name + ' 그림 없음');
        }
      }
      return bad;
    })()`));
    // expect: 카드는 주제마다 8종 이상, 힌트는 4개이고 정답 이름이 드러나지 않는다. 첫 힌트와 마지막 힌트는 주제 안에서 서로 다르다
    expect(bad).toEqual([]);
  });

  test('TC-101: 놀이 화면은 PC에서 스크롤 없이 한 화면에 표시', async ({ page }) => {
    const fits = async (label: string) => {
      const over = await page.evaluate(async () => {
        await Promise.all(document.querySelector('.screen.visible')!.getAnimations().map(a => a.finished));
        const d = document.documentElement;
        return [d.scrollWidth - innerWidth, d.scrollHeight - innerHeight];
      });
      expect(over[0], `${label} 가로`).toBeLessThanOrEqual(0);
      expect(over[1], `${label} 세로`).toBeLessThanOrEqual(0);
    };
    for (const viewport of [{ width: 1920, height: 945 }, { width: 1280, height: 585 }, { width: 1024, height: 640 }]) {
      await page.setViewportSize(viewport);
      await openModes(page);
      for (const mode of ['category', 'memory', 'whoami', 'listen', 'sort']) {
        await page.locator(`.mode-card[data-id="${mode}"]`).click();
        await fits(`${viewport.width} ${mode} 설정`);
      }
      for (const size of ['easy', 'normal', 'hard', 'expert', 'master']) {
        await page.evaluate(s => eval(`gameState.mode = 'memory'; playSetup.size = '${s}'; startGame()`), size);
        await fits(`${viewport.width} 카드 ${size}`);
      }
      for (const topic of ['animal', 'sea', 'dino', 'vehicle', 'job', 'cartoon']) {
        // 모든 대상에서 힌트를 전부 연 상태와 맞힌 상태를 확인
        await page.evaluate(t => eval(`gameState.mode = 'whoami'; playSetup.topic = '${t}'; startGame()`), topic);
        const count: number = await page.evaluate(() => eval('whoState.questions.length'));
        for (let i = 0; i < count; i++) {
          await page.evaluate(() => eval('openNextClue(); openNextClue(); openNextClue()'));
          await fits(`${viewport.width} ${topic} ${i + 1} 힌트`);
          await page.evaluate(() => eval('guessWho(whoState.questions[whoState.index].options.indexOf(whoState.questions[whoState.index].item))'));
          await fits(`${viewport.width} ${topic} ${i + 1} 정답`);
          await page.evaluate(() => eval('nextWho()'));
        }
        await fits(`${viewport.width} 결과`);
      }
      for (const level of ['easy', 'normal', 'hard']) {
        await page.evaluate(l => eval(`gameState.mode = 'listen'; playSetup.topic = 'all'; playSetup.level = '${l}'; startGame()`), level);
        for (const i of [0, 3, 9]) {
          // 그림을 모두 찾은 것처럼 이름까지 표시한 상태로 확인
          await page.evaluate(n => eval(`listenState.index = ${n}; renderListen(); document.querySelectorAll('.listen-tile').forEach((el, k) => { el.classList.add('found'); el.querySelector('.listen-name').textContent = listenState.questions[${n}].tiles[k][0]; })`), i);
          await fits(`${viewport.width} 듣고 찾기 ${level} ${i + 1}`);
        }
      }
      // 끼리끼리 모으기: 모든 주제에서 처음, 도움말이 나온 상태, 바구니가 가득 찬 상태를 확인
      const themes: [string, string][] = await page.evaluate(() => eval('SORT_THEMES.map(t => [t.id, t.level])'));
      for (const [id, level] of themes) {
        await page.evaluate(([i, l]) => eval(`gameState.mode = 'sort'; playSetup.sort = '${i}'; playSetup.level = '${l}'; startGame()`), [id, level]);
        await fits(`${viewport.width} 모으기 ${id}`);
        await page.evaluate(() => eval('dropSort((sortState.queue[0].basket + 1) % sortState.theme.baskets.length)'));
        await fits(`${viewport.width} 모으기 ${id} 도움말`);
        await page.evaluate(() => eval('while (sortState.index < sortState.queue.length - 1) { dropSort(sortState.queue[sortState.index].basket); clearTimeout(playTimer); sortState.index++; renderSortItem(); }'));
        await fits(`${viewport.width} 모으기 ${id} 가득`);
      }
    }
  });
});
