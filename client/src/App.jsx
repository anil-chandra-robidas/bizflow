import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { forceSessionCleared, hydrateSessionThunk } from './features/auth/store/authSlice.js';
import { getAccessToken } from './features/auth/utils/tokenStorage.js';
import AppRouter from './routes/AppRouter.jsx';
import { setUnauthorizedHandler } from './services/apiClient.js';

export default function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      dispatch(forceSessionCleared());
    });

    if (getAccessToken()) {
      dispatch(hydrateSessionThunk());
    }

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [dispatch]);

  return <AppRouter />;
}
