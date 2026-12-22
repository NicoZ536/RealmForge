// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PixelRaster } from '../../src/gfx/pixel';
import { usePicture } from '../../src/ui/kit/pictures';

const raster = (width: number): PixelRaster => ({ width, height: 1, rgba: new Uint8ClampedArray(width * 4) });

function Picture({ id, make, before }: { id: string; make: () => PixelRaster; before?: () => void }) {
  const picture = usePicture(id, make);
  // Läuft nach dem Rendern, aber vor den Effekten des Hooks.
  useLayoutEffect(() => { before?.(); }, [before]);
  return <i>{picture ? picture.width : 'leer'}</i>;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('Nachgereichte Bilder', () => {
  it('zeigt ein Bild auch, wenn es zwischen Rendern und Effekt für ein anderes Bauteil fertig wurde', () => {
    const first = render(<Picture id="haus" make={() => raster(3)} />);
    expect(first.container.textContent).toBe('leer');
    const second = render(<Picture id="haus" make={() => raster(3)} before={() => vi.runAllTimers()} />);
    expect(first.container.textContent).toBe('3');
    expect(second.container.textContent).toBe('3');
  });

  it('lässt ein misslungenes Bild leer und zeichnet die übrigen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(<><Picture id="kaputt" make={() => { throw new Error('Modell fehlt'); }} /><Picture id="heil" make={() => raster(5)} /></>);
    act(() => { vi.runAllTimers(); });
    expect(container.textContent).toBe('leer5');
  });
});
