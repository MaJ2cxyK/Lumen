import { describe, expect, it } from 'vitest';
import { PREVIEW_COMMANDS } from './commands';
import { registeredCommands } from './registry';

describe('preview command registry', () => {
  it('registers every declared command exactly once', () => {
    expect(new Set(PREVIEW_COMMANDS).size).toBe(PREVIEW_COMMANDS.length);
    expect(new Set(registeredCommands())).toEqual(new Set(PREVIEW_COMMANDS));
  });
});
