import { useState } from 'react';

/** Book cover with a graceful fallback when the remote placeholder fails to load. */
export function CoverImage({ src, title, className = '' }: { src: string; title: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div role="img" aria-label={`Cover of ${title}`} data-testid="cover-fallback" className={`flex aspect-[2/3] self-start items-center justify-center bg-primary/20 p-3 text-center text-sm font-bold uppercase tracking-wide text-fg ${className}`}>
        {title}
      </div>
    );
  }
  return <img src={src} alt={`Cover of ${title}`} loading="lazy" onError={() => setFailed(true)} className={`aspect-[2/3] self-start bg-field object-cover ${className}`} />;
}
