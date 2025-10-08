export default function Head() {
  return (
    <>
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />

      {/* Android / Chrome PWA */}
      <link rel="manifest" href="/manifest.webmanifest" />
      <meta name="theme-color" content="#0a97a1" />
      <meta name="mobile-web-app-capable" content="yes" />

      {/* iOS PWA Fullscreen */}
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content="Arsheef" />

      {/* Optional icons - replace with real PNGs when available */}
      {/* <link rel="apple-touch-icon" href="/icons/icon-192.png" /> */}

      <title>Arsheef</title>
    </>
  );
}
