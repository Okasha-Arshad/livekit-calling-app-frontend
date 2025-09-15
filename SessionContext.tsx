import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

interface SessionContextValue {
  sessionId: number;
  username: string;
  loading: boolean;
  setPermissionDialogActive: (active: boolean) => void;
}

const SessionContext = createContext<SessionContextValue>({ 
  sessionId: 0, 
  username: '', 
  loading: true, 
  setPermissionDialogActive: () => {} 
});

export const useSession = (): SessionContextValue => useContext(SessionContext);

const BACKEND_BASE_URL = 'https://7a6b062e77b1.ngrok-free.app';

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessionId, setSessionId] = useState<number>(0);
  const [username, setUsername] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [isPermissionDialogActive, setIsPermissionDialogActive] = useState<boolean>(false);

  const deleteSession = async (id: number) => {
    try {
      await fetch(`${BACKEND_BASE_URL}/v1/sessions/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      // noop
    }
  };

  const hasAttemptedFetchRef = useRef(false);
  const appStateRef = useRef<string>(AppState.currentState);

  useEffect(() => {
    let isCancelled = false;

    const attemptFetch = async (attempt: number = 1) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7000);
        const response = await fetch(`${BACKEND_BASE_URL}/v1/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!response.ok) throw new Error(String(response.status));
        const session = await response.json();
        if (isCancelled) return;
        setSessionId(session.id ?? 0);
        setUsername(session.username ?? '');
        setLoading(false);
      } catch (error) {
        if (isCancelled) return;
        if (attempt < 3) {
          setTimeout(() => attemptFetch(attempt + 1), 1000 * attempt);
        } else {
          setSessionId(0);
          setUsername('Guest User');
          setLoading(false);
        }
      }
    };

    const maybeFetch = () => {
      if (appStateRef.current === 'active' && !hasAttemptedFetchRef.current) {
        hasAttemptedFetchRef.current = true;
        attemptFetch();
      }
    };

    // initial check
    maybeFetch();

    const subscription = AppState.addEventListener('change', (nextAppState: string) => {
      appStateRef.current = nextAppState;
      if (nextAppState === 'active') {
        maybeFetch();
      }
    });

    return () => {
      isCancelled = true;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    const handleAppStateChange = (nextAppState: string) => {
      if (nextAppState === 'background' && sessionId > 0) {
        // Only delete session if we're not in the middle of a permission request
        if (!isPermissionDialogActive) {
          deleteSession(sessionId);
        }
        // If permission dialog is active, we'll skip deletion
        // The session will be cleaned up when the user actually backgrounds the app later
      }
    };
    
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription?.remove();
    };
  }, [sessionId, isPermissionDialogActive]);

  return (
    <SessionContext.Provider value={{ 
      sessionId, 
      username, 
      loading, 
      setPermissionDialogActive: setIsPermissionDialogActive 
    }}>
      {children}
    </SessionContext.Provider>
  );
}; 