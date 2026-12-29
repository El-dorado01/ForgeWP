/**
 * In the dev server WpLink changes the URL itself, so the browser doesn't
 * reset the scroll position. The link has to do it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WpLink } from '../../../react/src/components/Link.tsx';

let sections;

function click(href, event = {}) {
  const e = {
    button: 0,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    ...event,
  };
  WpLink({ href }).props.onClick(e);
  return e;
}

beforeEach(() => {
  sections = {};
  const location = new URL('http://localhost:5173/');
  const go = (_state, _title, href) => {
    location.href = new URL(href, location.href).href;
  };
  vi.stubGlobal('PopStateEvent', class extends Event {});
  vi.stubGlobal('document', {
    getElementById: (id) => sections[id] ?? null,
  });
  vi.stubGlobal('window', {
    location,
    history: { pushState: vi.fn(go), replaceState: vi.fn(go) },
    dispatchEvent: vi.fn(),
    requestAnimationFrame: (callback) => callback(),
    scrollTo: vi.fn(),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('WpLink scroll position in the dev server', () => {
  it('goes to the top of the next page', () => {
    const e = click('/post/2');
    expect(e.defaultPrevented).toBe(true);
    expect(window.location.pathname).toBe('/post/2');
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      left: 0,
      behavior: 'instant',
    });
  });

  it('goes to the section a hash names', () => {
    sections['über uns'] = { scrollIntoView: vi.fn() };
    click('/about#%C3%BCber%20uns');
    expect(sections['über uns'].scrollIntoView).toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('stays put when a same-page hash matches nothing', () => {
    click('#missing');
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('goes to the top when the next page has no such section', () => {
    click('/about#missing');
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it('leaves a click that opens a new tab to the browser', () => {
    const e = click('/post/2', { ctrlKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
