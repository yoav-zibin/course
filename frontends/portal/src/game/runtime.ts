import { evaluate } from './executor';
import { decodeResult, presentationSource, rulesSource } from './runtimeSource';
import { preparePresentationResponse } from './preparePresentationResponse';
import type { GameSpec, Json, PresentationResult } from './types';

export async function runPresentation(code: string, message: unknown, localState: Json = null): Promise<PresentationResult> {
  return decodeResult(await evaluate(presentationSource(code, message, localState)));
}

export async function runPreparedPresentation(spec: GameSpec, message: unknown, localState: Json, isCurrent: () => boolean) {
  const start=performance.now();
  const text = await evaluate(presentationSource(spec.ui_code, message, localState));
  const evaluated=performance.now();
  if (!isCurrent()) return;
  try {
    const prepared=await preparePresentationResponse(spec,text);
    return {...prepared,gameUiMs:evaluated-start,prepareSceneMs:performance.now()-evaluated};
  }
  catch (error) { if (isCurrent()) throw error; }
}

export async function executeGame(game: {server_code: string; game_schemas?: unknown}, name: string,
  args: unknown[], ctx: unknown, seed: number | string, now: number): Promise<Json> {
  const value = JSON.parse(await evaluate(rulesSource(game, name, args, ctx, seed, now)));
  if (!value || value.ok !== true) throw new Error(value?.message || 'Local game rules failed');
  return value.result;
}

/* One platform-built program in the same isolated runtime, for bounded
 * batch work (walkthrough drafts) that must not spin up a fresh iframe or
 * worker per simulated move. The source is built by platform code around
 * a game's rules, exactly as rulesSource builds a single call, and the
 * executor's source, output, and time limits apply unchanged. */
export async function executeIsolatedSource(source: string): Promise<string> {
  return evaluate(source);
}
