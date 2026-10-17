import { useCallback, useLayoutEffect } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { mainPageHistory } from './mainPageHistory.js';

export default function useMainPageHistory(user) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    mainPageHistory.visit(location, user, navigationType);
  }, [location, user, navigationType]);
  return useCallback(() => {
    const destination = mainPageHistory.back(location, user);
    // Replacing retires this Messages entry; browser Back must not create a
    // new Messages -> previous page -> Messages loop from this gesture.
    navigate(destination.path, { replace: true, state: destination.state });
  }, [location, navigate, user]);
}
