import React, { createContext, useContext, useRef } from 'react';

interface CallControlContextValue {
  endCallRef: React.MutableRefObject<(() => void) | null>;
}

const CallControlContext = createContext<CallControlContextValue>({
  endCallRef: { current: null },
});

export const useCallControl = () => useContext(CallControlContext);

export const CallControlProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const endCallRef = useRef<(() => void) | null>(null);

  return (
    <CallControlContext.Provider value={{ endCallRef }}>
      {children}
    </CallControlContext.Provider>
  );
}; 