import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BriefingView } from '../shared/briefing.ts';
import { BriefingService, briefingConfig } from './briefing.ts';

describe('briefingConfig', () => {
  it('derives the URL from the wallboard and refuses credentials', () => {
    expect(briefingConfig({ MONEYPRINT_WALLBOARD_URL: 'http://127.0.0.1:8765/wallboard.json?x=1' }).url).toBe('http://127.0.0.1:8765/briefing.json');
    expect(briefingConfig({ MONEYPRINT_BRIEFING_URL: 'http://u:p@host/briefing.json' }).url).toBeNull();
    expect(briefingConfig({ MONEYPRINT_BRIEFING_URL: 'file:///etc/passwd' }).url).toBeNull();
    expect(briefingConfig({ CUBEFARM_BRIEFING_POLL_MS: '1' }).pollMs).toBe(15_000);
  });
});

describe('BriefingService', () => {
  it('writes a question into the inbox and lists it until MoneyPrint does', async () => {
    const inbox = await fs.mkdtemp(path.join(os.tmpdir(), 'briefing-inbox-'));
    let body = { schema: 'moneyprint.briefing/v1', inquiries: [] as unknown[] };
    const views: BriefingView[] = [];
    const service = new BriefingService({
      config: { url: 'http://127.0.0.1:1/briefing.json', token: 'secret', inbox, pollMs: 60_000 },
      demo: false,
      changed: (v) => views.push(v),
      log: () => undefined,
      fetch: async (_url, init) => {
        expect(init.headers.authorization).toBe('Bearer secret');
        return { ok: true, status: 200, text: async () => JSON.stringify(body) };
      },
    });
    await service.poll();
    expect(service.current().state).toBe('live');
    const asked = await service.ask('  Wann könnte ich in Silber einsteigen? ');
    const files = (await fs.readdir(inbox)).filter((f) => f.endsWith('.json'));
    expect(files).toEqual([`${asked.id}.json`]);
    const written = JSON.parse(await fs.readFile(path.join(inbox, files[0]), 'utf8'));
    expect(written).toMatchObject({ id: asked.id, question: 'Wann könnte ich in Silber einsteigen?', asked_by: 'manager' });
    expect(service.current().inquiries[0].status).toBe('sent');

    body = { schema: 'moneyprint.briefing/v1', inquiries: [{ id: asked.id, question: written.question, status: 'queued', asked_at: written.asked_at }] };
    await service.poll();
    expect(service.current().inquiries.map((i) => i.status)).toEqual(['queued']);
    service.stop();
    await expect(service.ask('')).rejects.toMatchObject({ status: 400 });
    await fs.rm(inbox, { recursive: true, force: true });
  });

  it('refuses questions without an inbox and keeps the last view when a read fails', async () => {
    let fail = false;
    const service = new BriefingService({
      config: { url: 'http://127.0.0.1:1/briefing.json', token: null, inbox: null, pollMs: 60_000 },
      demo: false,
      changed: () => undefined,
      log: () => undefined,
      fetch: async () => {
        if (fail) throw new Error('fetch failed');
        return { ok: true, status: 200, text: async () => JSON.stringify({ schema: 'moneyprint.briefing/v1', briefing: { headline: 'A' } }) };
      },
    });
    await service.poll();
    fail = true;
    await service.poll();
    service.stop();
    expect(service.current().state).toBe('stale');
    expect(service.current().briefing?.headline).toBe('A');
    await expect(service.ask('Frage')).rejects.toMatchObject({ status: 503 });
  });

  it('rings the phone for a new proposal once and sends the decision into the inbox', async () => {
    const inbox = await fs.mkdtemp(path.join(os.tmpdir(), 'briefing-inbox-'));
    const proposal = (id: string, status = 'pending') => ({
      id,
      status,
      symbol: 'TRUG',
      pnl: -512.8,
      summary: 'Kauf 2 h nach dem Hoch',
      root_cause: 'Fade statt Momentum',
      changes: [{ rule: 'Kein Kauf >30 % unter Tageshoch', applies_to: 'movers', why: 'Fade' }],
      facts: { pct_below_high_at_entry: -47.51 },
    });
    let body: Record<string, unknown> = { schema: 'moneyprint.briefing/v1', proposals: [proposal('oldproposal1')] };
    const arrived: string[] = [];
    const service = new BriefingService({
      config: { url: 'http://127.0.0.1:1/briefing.json', token: null, inbox, pollMs: 60_000 },
      demo: false,
      changed: () => undefined,
      proposalArrived: (p) => arrived.push(p.id),
      log: () => undefined,
      fetch: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(body) }),
    });
    await service.poll(); // what was there before the office started rings nothing
    body = { ...body, proposals: [proposal('newproposal1'), proposal('oldproposal1')] };
    await service.poll();
    await service.poll();
    expect(arrived).toEqual(['newproposal1']);

    const decided = await service.decide('newproposal1', 'approve', '  passt so ');
    expect(decided.status).toBe('approved');
    const files = (await fs.readdir(inbox)).filter((f) => f.endsWith('.proposal-decision'));
    expect(files).toHaveLength(1);
    expect(JSON.parse(await fs.readFile(path.join(inbox, files[0]), 'utf8'))).toMatchObject({
      proposal_id: 'newproposal1',
      decision: 'approve',
      note: 'passt so',
      decided_by: 'manager',
    });
    await service.poll(); // MoneyPrint hasn't read it yet: the board keeps the decision
    expect(service.current().proposals[0].status).toBe('approved');
    await expect(service.decide('newproposal1', 'reject', '')).rejects.toMatchObject({ status: 409 });
    await expect(service.decide('oldproposal1', 'approve', '', [])).rejects.toMatchObject({ status: 400 });
    const partly = await service.decide('oldproposal1', 'approve', '', [{ index: 0, appliesTo: 'decide' }]);
    expect(partly.changes[0]).toMatchObject({ accepted: true, appliesTo: 'decide', proposedAppliesTo: 'movers' });
    const partlyFile = (await fs.readdir(inbox)).filter((f) => f.endsWith('.proposal-decision')).map((f) => path.join(inbox, f));
    const bodies = await Promise.all(partlyFile.map(async (f) => JSON.parse(await fs.readFile(f, 'utf8'))));
    expect(bodies.find((b) => b.proposal_id === 'oldproposal1')).toMatchObject({ rules: [{ index: 0, applies_to: 'decide' }] });
    expect(bodies.find((b) => b.proposal_id === 'newproposal1')).not.toHaveProperty('rules');
    await expect(service.decide('nope', 'approve', '')).rejects.toMatchObject({ status: 404 });
    await expect(service.decide('oldproposal1', 'maybe', '')).rejects.toMatchObject({ status: 400 });
    service.stop();
    await fs.rm(inbox, { recursive: true, force: true });
  });

  it('answers in the demo by itself, marked as a mock', async () => {
    let now = 1_000_000;
    const service = new BriefingService({
      config: { url: null, token: null, inbox: null, pollMs: 60_000 },
      demo: true,
      changed: () => undefined,
      log: () => undefined,
      now: () => now,
    });
    await service.poll();
    expect(service.current().state).toBe('mock');
    await service.ask('Robotik?');
    now += 31_000;
    await service.poll();
    service.stop();
    expect(service.current().inquiries[0].answer?.answer).toMatch(/^MOCK/);
  });
});
