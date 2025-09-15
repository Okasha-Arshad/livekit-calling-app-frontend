import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform, AppState } from 'react-native';
import RNCallKeep from 'react-native-callkeep';
// @ts-ignore
import BackgroundTimer from 'react-native-background-timer';
// @ts-ignore
import VoipPushNotification from 'react-native-voip-push-notification';
// @ts-ignore
import PushNotification from 'react-native-push-notification';
import { Room } from 'livekit-client';

interface BackgroundCallContextValue {
  isCallActive: boolean;
  currentCallId: string | null;
  isInitialized: boolean;
  startCall: (roomName: string, displayName: string, contactName?: string) => Promise<void>;
  endCall: () => void;
  answerCall: (callUUID: string) => void;
  rejectCall: (callUUID: string) => void;
  registerVoIPToken: (token: string) => void;
}

const BackgroundCallContext = createContext<BackgroundCallContextValue>({
  isCallActive: false,
  currentCallId: null,
  isInitialized: false,
  startCall: async () => {},
  endCall: () => {},
  answerCall: () => {},
  rejectCall: () => {},
  registerVoIPToken: () => {},
});

export const useBackgroundCall = () => useContext(BackgroundCallContext);

interface BackgroundCallProviderProps {
  children: React.ReactNode;
  onIncomingCall?: (callInfo: any) => void;
  onCallAccepted?: (callInfo: any) => void;
  onCallRejected?: (callInfo: any) => void;
  onCallEnded?: () => void;
}

const BACKEND_URL = 'https://4d8538da5b2a.ngrok-free.app';

export const BackgroundCallProvider: React.FC<BackgroundCallProviderProps> = ({
  children,
  onIncomingCall,
  onCallAccepted,
  onCallRejected,
  onCallEnded,
}) => {
  const [isCallActive, setIsCallActive] = useState(false);
  const [currentCallId, setCurrentCallId] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const backgroundTimerRef = useRef<number | null>(null);

  // CallKeep setup
  const setupCallKeep = () => {
    const options = {
      ios: {
        appName: 'AudioCallingApp',
        maximumCallGroups: '1',
        maximumCallsPerCallGroup: '1',
        supportsVideo: false,
        includesCallsInRecents: true,
        iconTemplateImageName: 'logo',
      },
      android: {
        alertTitle: 'Phone Permissions',
        alertDescription: 'This app needs access to your phone to make calls',
        cancelButton: 'Cancel',
        okButton: 'OK',
        imageName: 'phone_account_icon',
        additionalPermissions: [],
        foregroundService: {
          channelId: 'com.audiocallingapp.calls',
          channelName: 'Audio Calls',
          notificationTitle: 'AudioCallingApp is making a call',
          notificationIcon: 'ic_launcher',
        },
      },
    };

    RNCallKeep.setup(options);
    RNCallKeep.setAvailable(true);
    
    console.log('📞 CallKeep setup completed');
    setIsInitialized(true);
  };

  // VoIP Push Notification setup (iOS)
  const setupVoIPPushNotifications = () => {
    if (Platform.OS === 'ios') {
      VoipPushNotification.addEventListener('register', (token: any) => {
        console.log('📱 VoIP Push Token:', token);
        // Send token to your backend
        registerVoIPTokenOnServer(token);
      });

      VoipPushNotification.addEventListener('notification', (notification: any) => {
        console.log('📞 Incoming VoIP notification:', notification);
        handleIncomingVoIPCall(notification);
      });

      VoipPushNotification.registerVoipToken();
    }
  };

  // Android Push Notification setup
  const setupAndroidPushNotifications = () => {
    if (Platform.OS === 'android') {
      PushNotification.configure({
        onRegister: (token: any) => {
          console.log('📱 FCM Token:', token.token);
          registerPushTokenOnServer(token.token);
        },
        onNotification: (notification: any) => {
          console.log('📞 Incoming push notification:', notification);
          if (notification.userInteraction) {
            handleIncomingPushCall(notification);
          }
        },
        permissions: {
          alert: true,
          badge: true,
          sound: true,
        },
        popInitialNotification: true,
        requestPermissions: true,
      });

      PushNotification.createChannel(
        {
          channelId: 'call-channel',
          channelName: 'Call Notifications',
          channelDescription: 'Incoming call notifications',
          playSound: true,
          soundName: 'default',
          importance: 4,
          vibrate: true,
        },
        () => console.log('📱 Android call channel created')
      );
    }
  };

  const registerVoIPTokenOnServer = async (token: string) => {
    try {
      await fetch(`${BACKEND_URL}/v1/voip/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, platform: 'ios' }),
      });
      console.log('✅ VoIP token registered on server');
    } catch (error) {
      console.error('❌ Failed to register VoIP token:', error);
    }
  };

  const registerPushTokenOnServer = async (token: string) => {
    try {
      await fetch(`${BACKEND_URL}/v1/push/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, platform: 'android' }),
      });
      console.log('✅ Push token registered on server');
    } catch (error) {
      console.error('❌ Failed to register push token:', error);
    }
  };

  const handleIncomingVoIPCall = (notification: any) => {
    const { callerId, callerName, roomName, callUUID } = notification;
    
    console.log('📞 Handling incoming VoIP call:', { callerId, callerName, roomName });
    
    // Display native call UI
    RNCallKeep.displayIncomingCall(
      callUUID,
      callerName || 'Unknown Caller',
      callerName || 'Audio Call',
      'generic',
      false // hasVideo
    );

    onIncomingCall?.({ callerId, callerName, roomName, callUUID });
  };

  const handleIncomingPushCall = (notification: any) => {
    const { callerId, callerName, roomName, callUUID } = notification.data || notification;
    
    console.log('📞 Handling incoming push call:', { callerId, callerName, roomName });
    
    // Display native call UI
    RNCallKeep.displayIncomingCall(
      callUUID,
      callerName || 'Unknown Caller',
      callerName || 'Audio Call',
      'generic',
      false // hasVideo
    );

    onIncomingCall?.({ callerId, callerName, roomName, callUUID });
  };

  const startCall = async (roomName: string, displayName: string, contactName?: string) => {
    try {
      const callUUID = generateCallUUID();
      
      console.log('📞 Starting outgoing call:', { callUUID, roomName, contactName });
      
      // Start outgoing call UI
      RNCallKeep.startCall(callUUID, contactName || roomName, contactName || roomName);
      
      setCurrentCallId(callUUID);
      setIsCallActive(true);
      
      // Start background timer to keep connection alive
      startBackgroundTimer();
      
      // Don't connect to LiveKit here - let the main app handle that
      // The main app will detect isCallActive and show the appropriate UI
      
      console.log('✅ Background call started successfully');
    } catch (error) {
      console.error('❌ Failed to start background call:', error);
      endCall();
    }
  };



  const endCall = () => {
    console.log('📞 Ending background call');
    
    if (currentCallId) {
      RNCallKeep.endCall(currentCallId);
    }
    
    // Stop background timer
    stopBackgroundTimer();
    
    setIsCallActive(false);
    setCurrentCallId(null);
    
    onCallEnded?.();
  };

  const answerCall = (callUUID: string) => {
    console.log('📞 Answering call:', callUUID);
    
    RNCallKeep.answerIncomingCall(callUUID);
    setCurrentCallId(callUUID);
    setIsCallActive(true);
    
    // Start background timer
    startBackgroundTimer();
    
    onCallAccepted?.({ callUUID });
  };

  const rejectCall = (callUUID: string) => {
    console.log('📞 Rejecting call:', callUUID);
    
    RNCallKeep.rejectCall(callUUID);
    onCallRejected?.({ callUUID });
  };

  const startBackgroundTimer = () => {
    if (backgroundTimerRef.current) {
      BackgroundTimer.clearInterval(backgroundTimerRef.current);
    }
    
    // Keep app alive in background during call
    backgroundTimerRef.current = BackgroundTimer.setInterval(() => {
      console.log('🔄 Background call heartbeat');
    }, 10000); // 10 seconds
    
    console.log('⏰ Background timer started');
  };

  const stopBackgroundTimer = () => {
    if (backgroundTimerRef.current) {
      BackgroundTimer.clearInterval(backgroundTimerRef.current);
      backgroundTimerRef.current = null;
      console.log('⏰ Background timer stopped');
    }
  };

  const generateCallUUID = (): string => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  const registerVoIPToken = (token: string) => {
    registerVoIPTokenOnServer(token);
  };

  // Setup CallKeep event listeners
  useEffect(() => {
    const setupEventListeners = () => {
      // Call answered
      RNCallKeep.addEventListener('answerCall', ({ callUUID }) => {
        console.log('📞 CallKeep: Call answered', callUUID);
        answerCall(callUUID);
      });

      // Call rejected
      RNCallKeep.addEventListener('endCall', ({ callUUID }) => {
        console.log('📞 CallKeep: Call ended', callUUID);
        endCall();
      });

      // Call started
      RNCallKeep.addEventListener('didPerformDTMFAction', ({ callUUID, digits }) => {
        console.log('📞 CallKeep: DTMF', { callUUID, digits });
      });

      // Call held
      RNCallKeep.addEventListener('didPerformSetMutedCallAction', ({ callUUID, muted }) => {
        console.log('📞 CallKeep: Mute toggled', { callUUID, muted });
        // Mute/unmute will be handled by the main app's LiveKit room
      });

      // Audio session activation
      RNCallKeep.addEventListener('didActivateAudioSession', () => {
        console.log('📞 CallKeep: Audio session activated');
      });

      // Audio session deactivation
      RNCallKeep.addEventListener('didDeactivateAudioSession', () => {
        console.log('📞 CallKeep: Audio session deactivated');
      });
    };

    setupEventListeners();
    setupCallKeep();
    setupVoIPPushNotifications();
    setupAndroidPushNotifications();

    return () => {
      // Cleanup
      stopBackgroundTimer();
    };
  }, []);

  // Handle app state changes
  useEffect(() => {
    const handleAppStateChange = (nextAppState: string) => {
      console.log('📱 App state changed:', nextAppState);
      
      if (nextAppState === 'background' && isCallActive) {
        console.log('📞 App backgrounded during call - maintaining connection');
        // Keep call active in background
      } else if (nextAppState === 'active' && isCallActive) {
        console.log('📞 App foregrounded during call');
        // Update UI if needed
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [isCallActive]);

  const contextValue: BackgroundCallContextValue = {
    isCallActive,
    currentCallId,
    isInitialized,
    startCall,
    endCall,
    answerCall,
    rejectCall,
    registerVoIPToken,
  };

  return (
    <BackgroundCallContext.Provider value={contextValue}>
      {children}
    </BackgroundCallContext.Provider>
  );
}; 