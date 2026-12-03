import { describe, expect, it } from 'vitest';
import { registerSchema, sendMessageSchema, usernameSchema } from './index.js';

describe('@realtime/validators', () => {
  it('normalizes username to lowercase and rejects invalid characters', () => {
    expect(usernameSchema.parse('Alice_99')).toBe('alice_99');
    expect(() => usernameSchema.parse('ab')).toThrow();
    expect(() => usernameSchema.parse('bad user!')).toThrow();
  });

  it('validates registration payload', () => {
    const parsed = registerSchema.parse({
      username: 'Alice_01',
      displayName: 'Alice',
      email: 'ALICE@Example.com',
      password: 'Password123!',
    });
    expect(parsed.username).toBe('alice_01');
    expect(parsed.email).toBe('alice@example.com');
    expect(parsed.platform).toBe('WEB');
  });

  it('requires body or attachmentIds on sendMessageSchema', () => {
    expect(() =>
      sendMessageSchema.parse({
        clientMessageId: 'msg-1234',
        type: 'TEXT',
        body: '   ',
      }),
    ).toThrow();

    const valid = sendMessageSchema.parse({
      clientMessageId: 'msg-1234',
      type: 'TEXT',
      body: 'Hello REALTIME',
    });
    expect(valid.body).toBe('Hello REALTIME');
  });
});
