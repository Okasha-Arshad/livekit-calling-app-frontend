import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { useBackgroundCall } from './BackgroundCallService';

interface BackgroundCallOverlayProps {
  visible: boolean;
  roomName?: string;
  duration?: number;
  onReturnToCall?: () => void;
  onEndCall?: () => void;
}

const { width } = Dimensions.get('window');

const BackgroundCallOverlay: React.FC<BackgroundCallOverlayProps> = ({
  visible,
  roomName = 'Audio Call',
  duration = 0,
  onReturnToCall,
  onEndCall,
}) => {
  const { isCallActive, endCall } = useBackgroundCall();
  const [slideAnim] = useState(new Animated.Value(-100));
  const [pulseAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    if (visible && isCallActive) {
      // Slide in from top
      Animated.spring(slideAnim, {
        toValue: Platform.OS === 'ios' ? 50 : 20, // Account for status bar
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();

      // Pulse animation for active call indicator
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.start();

      return () => {
        pulseAnimation.stop();
      };
    } else {
      // Slide out
      Animated.timing(slideAnim, {
        toValue: -100,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, isCallActive, slideAnim, pulseAnim]);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleEndCall = () => {
    // Let the parent handle ending the call completely
    // This will end both LiveKit and background service
    onEndCall?.();
  };

  const handleReturnToCall = () => {
    onReturnToCall?.();
  };

  if (!visible || !isCallActive) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.overlay}>
        {/* Active call indicator */}
        <Animated.View
          style={[
            styles.activeIndicator,
            {
              transform: [{ scale: pulseAnim }],
            },
          ]}
        />

        {/* Call info */}
        <TouchableOpacity 
          style={styles.callInfo} 
          onPress={handleReturnToCall}
          activeOpacity={0.8}
        >
          <View style={styles.callDetails}>
            <Text style={styles.roomText} numberOfLines={1}>
              {roomName}
            </Text>
            <Text style={styles.statusText}>
              Tap to return • {formatDuration(duration)}
            </Text>
          </View>
          <View style={styles.waveContainer}>
            {[...Array(3)].map((_, i) => (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  { height: Math.random() * 15 + 5 },
                ]}
              />
            ))}
          </View>
        </TouchableOpacity>

        {/* End call button */}
        <TouchableOpacity 
          style={styles.endButton} 
          onPress={handleEndCall}
          activeOpacity={0.8}
        >
          <Text style={styles.endButtonText}>📞</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    paddingHorizontal: 16,
  },
  overlay: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  activeIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
    marginRight: 12,
  },
  callInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  callDetails: {
    flex: 1,
  },
  roomText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 2,
  },
  statusText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  waveContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    marginRight: 12,
  },
  waveBar: {
    width: 3,
    backgroundColor: '#22c55e',
    borderRadius: 1.5,
    opacity: 0.8,
  },
  endButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '135deg' }],
  },
  endButtonText: {
    fontSize: 18,
    color: 'white',
  },
});

export default BackgroundCallOverlay; 