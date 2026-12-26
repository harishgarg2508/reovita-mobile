import { Image, type ImageProps } from 'expo-image';
import { useEffect, useState } from 'react';

import { loadedPicture, loadPicture, type PictureSource } from '../model/exercise-picture-source';

// One picture of an exercise from the library. Loaded once per picture, so a re-render or a loop between pictures does not
// request it again.
export function ExercisePicture({ exerciseId, slot, ...props }: { exerciseId: string; slot: string } & Omit<ImageProps, 'source'>) {
  const key = `${exerciseId}/${slot}`;
  const [loaded, setLoaded] = useState<{ key: string; source: PictureSource } | null>(null);
  const source = loadedPicture(exerciseId, slot) ?? (loaded?.key === key ? loaded.source : null);

  useEffect(() => {
    if (loadedPicture(exerciseId, slot)) return;
    let active = true;
    loadPicture(exerciseId, slot)
      .then((found) => {
        if (active && found) setLoaded({ key, source: found });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [exerciseId, slot, key]);

  if (!source) return null;
  return <Image {...props} source={source} />;
}
