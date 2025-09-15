import React, { useEffect, useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaView, StatusBar, StyleSheet, Text, View, Animated, Easing, ActivityIndicator, Dimensions } from 'react-native';
import AudioCallingScreen from './AudioCallingApp';
import { SessionProvider, useSession } from './SessionContext';
import { NotificationProvider, useNotifications } from './NotificationService';
import { BackgroundCallProvider, useBackgroundCall } from './BackgroundCallService';
import { CallControlProvider, useCallControl } from './CallControlContext';
import BackgroundCallOverlay from './BackgroundCallOverlay';
import Toast from './Toast';

const Tab = createBottomTabNavigator();
const { width } = Dimensions.get('window');

// Custom Tab Icon Component
const TabIcon: React.FC<{ 
  name: string; 
  color: string; 
  size: number; 
  focused: boolean;
}> = ({ name, color, size, focused }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (focused) {
      Animated.spring(scaleAnim, {
        toValue: 1.2,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();
    } else {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();
    }
  }, [focused, scaleAnim]);

  const getIcon = () => {
    switch (name) {
      case 'Home':
        return '🏠';
      case 'Rooms':
        return '📞';
      default:
        return '🏠';
    }
  };

  return (
    <Animated.View 
      style={[
        styles.tabIconContainer,
        { transform: [{ scale: scaleAnim }] }
      ]}
    >
      <Text style={[styles.tabIcon, { color, fontSize: size }]}>
        {getIcon()}
      </Text>
    </Animated.View>
  );
};

// Home Tab Component
const HomeTab: React.FC = () => {
  const rotation = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const { sessionId, username, loading } = useSession();
  const { isConnectedToLobby } = useNotifications();

  // Animation effects
  useEffect(() => {
    // Spinner rotation animation
    const spinAnimation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    // Fade in animation
    const fadeAnimation = Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1000,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    });

    // Start animations
    spinAnimation.start();
    fadeAnimation.start();

    return () => {
      spinAnimation.stop();
    };
  }, [rotation, fadeAnim]);

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.container}>
      {/* Background Gradient */}
      <View style={styles.backgroundGradient} />
      
      {/* Floating decorative elements */}
      <View style={styles.floatingCircle1} />
      <View style={styles.floatingCircle2} />
      <View style={styles.floatingCircle3} />

      <Animated.View 
        style={[
          styles.centerContainer,
          { opacity: fadeAnim }
        ]}
      >
        <View style={styles.heroCircle}>
          {loading ? (
            <ActivityIndicator size="large" color="#6366f1" />
          ) : (
            <Animated.Image
              source={require('./assets/images/spinner.png')}
              style={[styles.spinner, { transform: [{ rotate: spin }] }]}
            />
          )}
        </View>
        
        <Text style={styles.title}>
          {loading ? 'Please wait' : username}
        </Text>
        <Text style={styles.subtitle}>
          {loading ? 'Loading...' : sessionId.toString()}
        </Text>
      </Animated.View>
    </View>
  );
};

// Rooms Tab Component (contains the existing AudioCallingScreen)
const RoomsTab: React.FC = () => {
  return <AudioCallingScreen />;
};

// AppContent component that includes notifications
const AppContent: React.FC = () => {
  const { sessionId, username, loading } = useSession();
  const { newSessionNotification, clearNotification } = useNotifications();
  const { isCallActive, currentCallId } = useBackgroundCall();
  const { endCallRef } = useCallControl();
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'info' | 'warning' | 'error'>('success');
  const [callDuration, setCallDuration] = useState(0);

  // Handle new session notifications
  useEffect(() => {
    if (newSessionNotification) {
      if (newSessionNotification.type === 'new_session') {
        // Don't show notification for the current user joining
        if (newSessionNotification.data.sessionId !== sessionId?.toString()) {
          setToastMessage(`${newSessionNotification.data.username} just joined the app!`);
          setToastType('success');
          setShowToast(true);
        }
      } else if (newSessionNotification.type === 'session_deleted') {
        // Don't show notification for the current user's session being deleted
        if (newSessionNotification.data.sessionId !== sessionId?.toString()) {
          setToastMessage(`${newSessionNotification.data.username} left the app`);
          setToastType('warning');
          setShowToast(true);
        }
      }
    }
  }, [newSessionNotification, sessionId]);

  const handleCloseToast = () => {
    setShowToast(false);
    clearNotification();
  };

  // Handle call duration timer
  useEffect(() => {
    let timer: any;
    if (isCallActive) {
      timer = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isCallActive]);

  const handleReturnToCall = () => {
    // Navigate to the Rooms tab where the call is active
    // This would be handled by your navigation logic
    console.log('📞 Returning to call');
  };

  const handleEndCallFromOverlay = () => {
    console.log('📞 End call requested from overlay');
    setCallDuration(0);
    
    // Call the registered end call function from AudioCallingApp
    if (endCallRef.current) {
      endCallRef.current();
    } else {
      console.warn('⚠️ No end call function registered');
    }
  };

  return (
    <>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon 
                name={route.name} 
                color={color} 
                size={size} 
                focused={focused}
              />
            ),
            tabBarActiveTintColor: '#667eea',
            tabBarInactiveTintColor: '#9ca3af',
            tabBarStyle: {
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              borderTopWidth: 0,
              paddingBottom: 8,
              paddingTop: 8,
              height: 70,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.15,
              shadowRadius: 12,
              elevation: 12,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
            },
            tabBarLabelStyle: {
              fontSize: 12,
              fontWeight: '600',
              marginTop: 4,
            },
            tabBarItemStyle: {
              paddingVertical: 4,
            },
            headerShown: false,
          })}
        >
          <Tab.Screen 
            name="Home" 
            component={HomeTab}
            options={{
              title: 'Home',
              tabBarLabel: 'Home',
            }}
          />
          <Tab.Screen 
            name="Rooms" 
            component={RoomsTab}
            options={{
              title: 'Rooms',
              tabBarLabel: 'Rooms',
            }}
          />
        </Tab.Navigator>
      </NavigationContainer>
      
      {/* Background Call Overlay */}
      <BackgroundCallOverlay
        visible={isCallActive}
        roomName={currentCallId ? `Room ${currentCallId.slice(0, 8)}` : 'Audio Call'}
        duration={callDuration}
        onReturnToCall={handleReturnToCall}
        onEndCall={handleEndCallFromOverlay}
      />

      {/* Toast Notifications */}
      <Toast
        visible={showToast}
        message={toastMessage}
        onClose={handleCloseToast}
        type={toastType}
        duration={4000}
      />
    </>
  );
};

// Wrapper to pass session data to NotificationProvider and BackgroundCallProvider
const ServicesWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { sessionId, username, loading } = useSession();
  
  const handleIncomingCall = (callInfo: any) => {
    console.log('📞 Incoming call received:', callInfo);
    // This would typically navigate to the call screen or show incoming call UI
    // For now we'll just log it
  };

  const handleCallAccepted = (callInfo: any) => {
    console.log('✅ Call accepted via system UI:', callInfo);
    // When user accepts call from system UI, we need to join the LiveKit room
    // This would trigger the room joining logic in AudioCallingApp
  };

  const handleCallRejected = (callInfo: any) => {
    console.log('❌ Call rejected via system UI:', callInfo);
    // Handle call rejection
  };

  const handleCallEnded = () => {
    console.log('📞 Call ended via system UI');
    // This is called when the system call UI ends the call
    // The main app will handle LiveKit disconnection
  };
  
  return (
    <NotificationProvider 
      userId={!loading && sessionId ? sessionId.toString() : undefined}
      displayName={!loading && username ? username : undefined}
    >
      <BackgroundCallProvider
        onIncomingCall={handleIncomingCall}
        onCallAccepted={handleCallAccepted}
        onCallRejected={handleCallRejected}
        onCallEnded={handleCallEnded}
      >
        <CallControlProvider>
          {children}
        </CallControlProvider>
      </BackgroundCallProvider>
    </NotificationProvider>
  );
};

const App: React.FC = () => {
  return (
    <SafeAreaView style={styles.appContainer}>
      <StatusBar barStyle="light-content" backgroundColor="#667eea" />
      <SessionProvider>
        <ServicesWrapper>
          <AppContent />
        </ServicesWrapper>
      </SessionProvider>
    </SafeAreaView>
  );
};

const CIRCLE_SIZE = 200;
const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    position: 'relative',
  },
  backgroundGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    backgroundColor: '#667eea',
  },
  floatingCircle1: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    top: 80,
    right: -30,
  },
  floatingCircle2: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(118, 75, 162, 0.15)',
    top: 200,
    left: -20,
  },
  floatingCircle3: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    top: 350,
    right: 40,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    zIndex: 1,
  },
  heroCircle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#667eea',
    shadowOpacity: 0.4,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 15 },
    elevation: 15,
    marginBottom: 40,
  },
  spinner: {
    width: 140,
    height: 140,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 12,
    color: 'white',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 20,
    opacity: 0.9,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // Tab Icon Styles
  tabIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabIcon: {
    textAlign: 'center',
  },
  statusContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  statusItem: {
    marginBottom: 8,
  },
  statusText: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});

export default App;
