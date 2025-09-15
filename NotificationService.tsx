import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, DataPacket_Kind } from 'livekit-client';

const BACKEND_BASE_URL = 'https://7a6b062e77b1.ngrok-free.app';

interface NotificationContextValue {
  isConnectedToLobby: boolean;
  newSessionNotification: SessionNotification | null;
  clearNotification: () => void;
}

interface SessionNotification {
  type: 'new_session' | 'session_deleted';
  data: {
    sessionId: string;
    username: string;
    createdAt: string;
    timestamp: string;
    deletedAt?: string; 
  };
}

const NotificationContext = createContext<NotificationContextValue>({
  isConnectedToLobby: false,
  newSessionNotification: null,
  clearNotification: () => {},
});

export const useNotifications = (): NotificationContextValue => useContext(NotificationContext);

export const NotificationProvider: React.FC<{ 
  children: React.ReactNode;
  userId?: string;
  displayName?: string;
}> = ({ children, userId, displayName }) => {
  const [isConnectedToLobby, setIsConnectedToLobby] = useState(false);
  const [newSessionNotification, setNewSessionNotification] = useState<SessionNotification | null>(null);
  const lobbyRoomRef = useRef<Room | null>(null);

  const clearNotification = () => {
    setNewSessionNotification(null);
  };

  const joinLobbyForNotifications = async (userIdParam: string, displayNameParam: string) => {
    try {
      console.log('🏛️ Joining lobby for notifications...', { userId: userIdParam, displayName: displayNameParam });
      
      // Get lobby access token
      const response = await fetch(`${BACKEND_BASE_URL}/v1/livekit/lobby/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userId: userIdParam, 
          displayName: displayNameParam 
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const { url, token, roomName } = await response.json();
      console.log('🎫 Received lobby token:', { url, roomName });
      
      // Create and connect to lobby room
      const lobbyRoom = new Room();
      lobbyRoomRef.current = lobbyRoom;
      
      // Listen for room metadata updates (new session notifications)
      lobbyRoom.on(RoomEvent.RoomMetadataChanged, (metadata) => {
        try {
          console.log('📩 Received lobby metadata update:', metadata);
          const notification = JSON.parse(metadata);
          if (notification.type === 'new_session') {
            console.log('🟢 New session notification:', notification.data);
            setNewSessionNotification(notification);
          } else if (notification.type === 'session_deleted') {
            console.log('🔴 Session deleted notification:', notification.data);
            setNewSessionNotification(notification);
          }
        } catch (error) {
          console.error('❌ Failed to parse notification:', error);
        }
      });

      // Handle connection events
      lobbyRoom.on(RoomEvent.Connected, () => {
        console.log('🏛️ Connected to lobby successfully');
        setIsConnectedToLobby(true);
      });

      lobbyRoom.on(RoomEvent.Disconnected, () => {
        console.log('🏛️ Disconnected from lobby');
        setIsConnectedToLobby(false);
      });

      lobbyRoom.on(RoomEvent.ConnectionStateChanged, (state) => {
        console.log('🏛️ Lobby connection state changed:', state);
      });

      // Connect to the lobby
      await lobbyRoom.connect(url, token);
      console.log('🏛️ Successfully connected to lobby for notifications');
      
      return lobbyRoom;
    } catch (error) {
      console.error('❌ Failed to join lobby:', error);
      setIsConnectedToLobby(false);
      return null;
    }
  };

  const leaveLobby = async () => {
    if (lobbyRoomRef.current) {
      console.log('🏛️ Leaving lobby...');
      await lobbyRoomRef.current.disconnect();
      lobbyRoomRef.current = null;
      setIsConnectedToLobby(false);
    }
  };

  // Join lobby when userId and displayName are available
  useEffect(() => {
    if (userId && displayName && !isConnectedToLobby && !lobbyRoomRef.current) {
      joinLobbyForNotifications(userId, displayName);
    }
  }, [userId, displayName, isConnectedToLobby]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      leaveLobby();
    };
  }, []);

  return (
    <NotificationContext.Provider value={{
      isConnectedToLobby,
      newSessionNotification,
      clearNotification,
    }}>
      {children}
    </NotificationContext.Provider>
  );
}; 