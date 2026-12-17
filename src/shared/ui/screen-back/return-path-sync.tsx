import { useEffect } from 'react';
import { useGlobalSearchParams } from 'expo-router';

import { setActiveReturnPath } from './return-path';

// Mounted once in the root layout. Follows the current URL's ?return= value, so a back button goes there first.
// Only in-app paths are accepted (they start with "/").
export function ReturnPathSync() {
  const params = useGlobalSearchParams<{ return?: string | string[] }>();
  const raw = Array.isArray(params.return) ? params.return[0] : params.return;
  const path = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
  useEffect(() => {
    setActiveReturnPath(path);
  }, [path]);
  return null;
}
