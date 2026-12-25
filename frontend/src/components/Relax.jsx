import React from 'react';
import { Coffee, Clock } from 'lucide-react';

export default function Relax() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center h-full min-h-0 overflow-y-auto bg-surface-canvas p-4 sm:p-6 text-center">
      <div className="max-w-md w-full bg-surface-base p-6 sm:p-8 rounded-2xl border border-line shadow-sm space-y-5">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 flex items-center justify-center mx-auto"
        >
          <Coffee className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-bold text-ink-primary">Relax &amp; Wellness Corner</h2>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Take a breather between shifts. Interactive games, shift wellness check-ins, and team appreciation tools are planned for a future release.
          </p>
        </div>

        <blockquote className="p-4 bg-surface-subtle rounded-xl border border-line text-ink-secondary text-sm italic">
          &ldquo;Work hard, stay connected, and remember to take a deep breath.&rdquo;
        </blockquote>

        <div className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
          <Clock className="w-4 h-4" aria-hidden="true" />
          <span>Scheduled for Extension Phase</span>
        </div>
      </div>
    </div>
  );
}
