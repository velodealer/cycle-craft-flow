import { assertEquals } from 'jsr:@std/assert';
import { canSyncFaultStage, stageFromFaults } from './fault-stage.ts';

Deno.test('undecided issue waits for approval', () => {
  assertEquals(stageFromFaults([{ status: 'reported' }, { status: 'approved' }], true), 'pending_approval');
});
Deno.test('approved issue means repair', () => {
  assertEquals(stageFromFaults([{ status: 'approved' }], true), 'repair');
});
Deno.test('deferred approved issue does not pull a bike back to repair', () => {
  assertEquals(stageFromFaults([{ status: 'approved', deferred: true }, { status: 'repaired' }], true), 'ready');
  assertEquals(stageFromFaults([{ status: 'awaiting_part', deferred: true }], false), null);
});
Deno.test('all repaired or declined releases a completed inspection', () => {
  assertEquals(stageFromFaults([{ status: 'repaired' }, { status: 'declined' }], true), 'ready');
});

Deno.test('fault sync never pulls Ready, Photos or Listed backwards', () => {
  assertEquals(canSyncFaultStage('ready'), false);
  assertEquals(canSyncFaultStage('photos'), false);
  assertEquals(canSyncFaultStage('listed'), false);
  assertEquals(canSyncFaultStage('inspection'), true);
  assertEquals(canSyncFaultStage('pending_approval'), true);
  assertEquals(canSyncFaultStage('repair'), true);
});
