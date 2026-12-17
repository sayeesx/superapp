import { useEffect, useState } from 'react';

/**
 * Smooth single-line typewriter hook that cycles through contextual search suggestions.
 */
export function useTypewriter(words: string[], typingMs = 68, deletingMs = 36, pauseMs = 1350): string {
  const wordsKey = words.join('|');
  const [wordIdx, setWordIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setWordIdx(0);
    setCharIdx(0);
    setDeleting(false);
  }, [wordsKey]);

  useEffect(() => {
    if (words.length === 0) return;
    const current = words[wordIdx % words.length] || '';

    if (!deleting && charIdx < current.length) {
      const t = setTimeout(() => setCharIdx((c) => c + 1), typingMs);
      return () => clearTimeout(t);
    }

    if (!deleting && charIdx === current.length) {
      const t = setTimeout(() => setDeleting(true), pauseMs);
      return () => clearTimeout(t);
    }

    if (deleting && charIdx > 0) {
      const t = setTimeout(() => setCharIdx((c) => c - 1), deletingMs);
      return () => clearTimeout(t);
    }

    if (deleting && charIdx === 0) {
      setDeleting(false);
      setWordIdx((i) => (i + 1) % words.length);
    }
  }, [words, wordsKey, wordIdx, charIdx, deleting, typingMs, deletingMs, pauseMs]);

  const current = words[wordIdx % words.length] || '';
  return current.slice(0, charIdx);
}
