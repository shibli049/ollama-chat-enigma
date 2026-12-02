import { parseMessage } from './messageUtils';

describe('parseMessage', () => {
  it('splits reasoning from the answer', () => {
    expect(parseMessage('<think> plan it </think>  The answer')).toEqual({
      reasoning: 'plan it',
      answer: 'The answer',
    });
  });

  it('keeps multiline reasoning', () => {
    const { reasoning } = parseMessage('<think>line 1\nline 2</think>done');
    expect(reasoning).toBe('line 1\nline 2');
  });

  it('returns the content unchanged when there is no think block', () => {
    expect(parseMessage('just text')).toEqual({ reasoning: '', answer: 'just text' });
  });
});
