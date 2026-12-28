export async function printHtmlDocument(html: string): Promise<void> {
  if (typeof document === 'undefined') return;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  const cleanup = () => {
    try {
      iframe.remove();
    } catch {
      // ignore cleanup error
    }
  };

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      cleanup();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    // Wait for all embedded images (e.g. QR data URLs) to decode before opening print dialog
    const imgs = Array.from(doc.images || []);
    if (imgs.length > 0) {
      await Promise.race([
        Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) {
                  resolve();
                  return;
                }
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              })
          )
        ),
        new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
      ]);
    } else {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
    }

    win.addEventListener('afterprint', () => window.setTimeout(cleanup, 300), { once: true });
    win.focus();
    win.print();
    // Safety cleanup if browser does not emit afterprint
    window.setTimeout(cleanup, 60_000);
  } catch {
    cleanup();
  }
}
