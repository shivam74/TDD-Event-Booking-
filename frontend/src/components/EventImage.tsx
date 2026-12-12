import { useState } from 'react';
import type { EventCategory } from '../types/api';
import { getCategoryLabel, getEventPhotoUrl } from '../utils/format';

export function EventImage({
  category,
  code,
  title,
  className,
}: {
  category: EventCategory;
  code: string;
  title: string;
  className?: string;
}) {
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return (
      <div
        className={`flex items-center justify-center bg-stone-800 text-sm font-medium text-stone-200 ${className ?? ''}`}
      >
        {getCategoryLabel(category)}
      </div>
    );
  }

  return (
    <img
      src={getEventPhotoUrl(category, code)}
      alt={title}
      loading="lazy"
      onError={() => setImageError(true)}
      className={className}
    />
  );
}
