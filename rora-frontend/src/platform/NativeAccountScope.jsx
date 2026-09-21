import { Fragment } from 'react';
import { useAuth } from '../useAuth.js';
import { isNativeTrial } from './native.js';

export default function NativeAccountScope({ children }) {
  const { user } = useAuth();
  return <Fragment key={isNativeTrial() ? String(user?.id || 'signed-out') : 'web'}>{children}</Fragment>;
}
