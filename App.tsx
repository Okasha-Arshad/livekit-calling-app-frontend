import React, { useEffect, useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaView, StatusBar, StyleSheet, Text, View, Animated, Easing, ActivityIndicator, AppState, Image } from 'react-native';
import AudioCallingScreen from './AudioCallingApp';

const Tab = createBottomTabNavigator();

// Home Tab Component
const HomeTab: React.FC = () => {
  const rotation = useRef(new Animated.Value(0)).current;
  const [sessionId, setSessionId] = useState<number>(0);
  const [username, setUsername] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Function to delete session from backend
  const deleteSession = async (id: number) => {
    try {
      const response = await fetch(`http://192.168.1.28:3000/v1/sessions/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        console.log('✅ Session deleted successfully');
      } else {
        console.error('❌ Failed to delete session');
      }
    } catch (error) {
      console.error('❌ Error deleting session:', error);
    }
  };

  // Fetch session from backend
  useEffect(() => {
    const fetchSession = async () => {
      try {
        const response = await fetch('http://192.168.1.28:3000/v1/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const session = await response.json();
        setSessionId(session.id);
        setUsername(session.username);
      } catch (error) {
        console.error('❌ Failed to fetch session:', error);
        setSessionId(0); // Fallback
        setUsername('Guest User'); // Fallback
      } finally {
        setLoading(false);
      }
    };
    fetchSession();
  }, []);

  // Handle app state changes (app closing/backgrounding)
  useEffect(() => {
    const handleAppStateChange = (nextAppState: string) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        // App is going to background or becoming inactive
        if (sessionId > 0) {
          console.log('📱 App going to background, deleting session...');
          deleteSession(sessionId);
        }
      }
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    // Cleanup function - delete session when component unmounts
    return () => {
      subscription?.remove();
      if (sessionId > 0) {
        console.log('🧹 Component unmounting, deleting session...');
        deleteSession(sessionId);
      }
    };
  }, [sessionId]);

  // Animation effect
  useEffect(() => {
    rotation.setValue(0);
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [rotation]);

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.centerContainer}>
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
    </View>
  );
};

// Rooms Tab Component (contains the existing AudioCallingScreen)
const RoomsTab: React.FC = () => {
  return <AudioCallingScreen />;
};

const App: React.FC = () => {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f5f5f5" />
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            tabBarActiveTintColor: '#4CAF50',
            tabBarInactiveTintColor: '#9E9E9E',
            tabBarStyle: {
              backgroundColor: 'white',
              borderTopWidth: 1,
              borderTopColor: '#e0e0e0',
              paddingBottom: 5,
              paddingTop: 5,
              height: 60,
            },
            headerStyle: {
              backgroundColor: '#4CAF50',
            },
            headerTintColor: 'white',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        >
          <Tab.Screen 
            name="Home" 
            component={HomeTab}
            options={{
              title: 'Home',
              tabBarIcon: ({ color, size }) => (
                <Text style={{ fontSize: size, color }}>🏠</Text>
              ),
            }}
          />
          <Tab.Screen 
            name="Rooms" 
            component={RoomsTab}
            options={{
              title: 'Rooms',
              tabBarIcon: ({ color, size }) => (
                <Text style={{ fontSize: size, color }}>📞</Text>
              ),
            }}
          />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaView>
  );
};

const CIRCLE_SIZE = 200;
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: '#f5f5f5',
  },
  heroCircle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    marginBottom: 24,
  },
  spinner: {
    width: 150,
    height: 150,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 6,
    color: '#333',
  },
  subtitle: {
    fontSize: 16,
    opacity: 0.8,
    color: '#666',
  },
});

export default App;
