'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface LazyImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  wrapperClassName?: string;
  fallback?: React.ReactNode;
}

/**
 * Reusable LazyImage with IntersectionObserver pre-loading, skeleton shimmer,
 * native `loading="lazy"` + `decoding="async"`, and graceful error fallback.
 */
export function LazyImage({
  src,
  alt,
  className = '',
  wrapperClassName = '',
  fallback = null,
  ...rest
}: LazyImageProps) {
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    setLoaded(false);
    setErrored(false);
  }, [src]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '180px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (errored && fallback) {
    return <>{fallback}</>;
  }

  return (
    <span ref={ref} className={`relative block overflow-hidden ${wrapperClassName}`}>
      {!loaded && !errored && (
        <span
          aria-hidden="true"
          className="ct-skeleton absolute inset-0 block h-full w-full"
        />
      )}
      {inView && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            setLoaded(true);
            rest.onLoad?.(e);
          }}
          onError={(e) => {
            setErrored(true);
            rest.onError?.(e);
          }}
          className={`${className} transition-opacity duration-300 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
          {...rest}
        />
      )}
    </span>
  );
}
