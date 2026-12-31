import { useEffect, useRef, useState } from 'react';

const NATIVE_KEY = '625093e2ab147d99ffc012127ac0f588';
const BANNER_KEY = '8fcfaad03ea734a227ac5347711288ce';

// 468x60 banner, isolated in its own frame. Skipped on screens too narrow for it.
export function BannerAd() {
  const [fits] = useState(() => window.matchMedia('(min-width: 640px)').matches);
  if (!fits) return null;

  const html = `<body style="margin:0"><script>atOptions={'key':'${BANNER_KEY}','format':'iframe','height':60,'width':468,'params':{}};</script><script data-cfasync="false" src="https://bauval.org/22/${BANNER_KEY}"></script></body>`;

  return (
    <div className="flex justify-center my-6 no-print">
      <iframe title="Advertisement" srcDoc={html} width={468} height={60} scrolling="no" style={{ border: 0 }} />
    </div>
  );
}

// Native banner: the script is added after React has created the container.
export function NativeAd() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;

    const container = document.createElement('div');
    container.id = `container-${NATIVE_KEY}`;
    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    script.src = `https://bauval.org/21/${NATIVE_KEY}`;
    box.append(container, script);

    return () => { box.innerHTML = ''; };
  }, []);

  return <div ref={ref} className="w-full my-8 no-print" />;
}
