import { describe, expect, it } from 'vitest';
import { channelStatus, pollInterval } from './realtime';

describe('tempo real', () => {
  it('volta à consulta a cada 60 s quando o canal cai', () => {
    expect(pollInterval('live')).toBe(false);
    expect(pollInterval('down')).toBe(60_000);
    expect(pollInterval('connecting')).toBe(60_000);
  });
  it('traduz o status do canal', () => {
    expect(channelStatus('SUBSCRIBED')).toBe('live');
    expect(channelStatus('CHANNEL_ERROR')).toBe('down');
    expect(channelStatus('TIMED_OUT')).toBe('down');
    expect(channelStatus('CLOSED')).toBe('down');
    expect(channelStatus('JOINING')).toBe('connecting');
  });
});
