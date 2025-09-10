import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import {
  LiveKitRoom,
  useRoomContext,
  useParticipants,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';

// Your backend URL where you generate JWT tokens
const BACKEND_URL = 'http://192.168.1.28:3000'; // Replace with your actual backend URL
const LIVEKIT_URL = 'wss://qluworld-sample-wb8oiabf.livekit.cloud'; // Replace with your LiveKit server URL

interface AudioCallInterfaceProps {
  onLeave: () => void;
}

const AudioCallingScreen: React.FC = () => {
  const [token, setToken] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);
  const [roomName] = useState<string>('room-1'); // Room stays same for all users
  const [userId, setUserId] = useState<string>(''); // Dynamic user ID
  const [displayName, setDisplayName] = useState<string>(''); // Dynamic display name
  const [loading, setLoading] = useState<boolean>(false);

  // Request microphone permission
  const requestMicrophonePermission = async (): Promise<boolean> => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message: 'This app needs access to your microphone for audio calling.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true;
  };

  // Generate JWT token from backend
  const generateToken = async (): Promise<string | null> => {
    if (!userId || !displayName) {
      Alert.alert('Error', 'Please enter both User ID and Display Name');
      return null;
    }

    try {
      setLoading(true);
      const response = await fetch(`${BACKEND_URL}/v1/livekit/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomName: roomName,
          userId,
          displayName,
        }),
      });
      
      const data = await response.json();
      console.log('Generated token:', data.token);
      return data.token;
    } catch (error) {
      console.error('Error generating token:', error);
      Alert.alert('Error', 'Failed to generate token');
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Join the audio call
  const joinCall = async (): Promise<void> => {
    const hasPermission = await requestMicrophonePermission();
    if (!hasPermission) {
      Alert.alert('Permission Denied', 'Microphone permission is required');
      return;
    }

    const generatedToken = await generateToken();
    if (generatedToken) {
      setToken(generatedToken);
      setConnected(true);
    }
  };

  // Leave the call
  const leaveCall = (): void => {
    setToken('');
    setConnected(false);
  };

  if (!connected) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Audio Calling App</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter User ID"
          value={userId}
          onChangeText={setUserId}
        />
        <TextInput
          style={styles.input}
          placeholder="Enter Display Name"
          value={displayName}
          onChangeText={setDisplayName}
        />

        <Text style={styles.info}>Room: {roomName}</Text>

        <TouchableOpacity
          style={[styles.button, styles.joinButton]}
          onPress={joinCall}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Connecting...' : 'Join Audio Call'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <LiveKitRoom
      serverUrl={LIVEKIT_URL}
      token={token}
      connect={true}
      audio={true}
      video={false}
      options={{
        adaptiveStream: true,
        dynacast: true,
      }}
      onConnected={() => console.log('Connected to room')}
      onDisconnected={() => {
        console.log('Disconnected from room');
        setConnected(false);
      }}
      onError={(error: Error) => {
        console.error('Room error:', error);
        Alert.alert('Connection Error', error.message);
      }}
    >
      <AudioCallInterface onLeave={leaveCall} />
    </LiveKitRoom>
  );
};

// Component for the audio call interface
const AudioCallInterface: React.FC<AudioCallInterfaceProps> = ({ onLeave }) => {
  const room = useRoomContext();
  const participants = useParticipants();
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState<boolean>(false);

  // Get audio tracks for monitoring
  const audioTracks = useTracks([Track.Source.Microphone], {
    onlySubscribed: false,
  });

  const toggleMicrophone = async (): Promise<void> => {
    if (room) {
      await room.localParticipant.setMicrophoneEnabled(!isMuted);
      setIsMuted(!isMuted);
    }
  };

  const toggleSpeaker = (): void => {
    setIsSpeakerOn(!isSpeakerOn);
    console.log('Speaker toggled:', !isSpeakerOn);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Audio Call Active</Text>
      
      <View style={styles.participantsList}>
        <Text style={styles.participantsTitle}>
          Participants ({participants.length})
        </Text>
        {participants.map((participant) => (
          <View key={participant.sid} style={styles.participant}>
            <Text style={styles.participantName}>
              {participant.name || participant.identity}
              {participant.isLocal && ' (You)'}
            </Text>
            <Text style={styles.participantStatus}>
              {participant.isMicrophoneEnabled ? '🎤' : '🔇'}
              {participant.isSpeaking ? ' 🔊' : ''}
            </Text>
          </View>
        ))}
      </View>

      {audioTracks.length > 0 && (
        <View style={styles.audioInfo}>
          <Text style={styles.audioInfoText}>
            🎵 {audioTracks.length} audio track(s) active
          </Text>
        </View>
      )}

      <View style={styles.controls}>
        <TouchableOpacity
          style={[
            styles.controlButton,
            isMuted ? styles.mutedButton : styles.activeButton
          ]}
          onPress={toggleMicrophone}
        >
          <Text style={styles.controlButtonText}>
            {isMuted ? '🔇' : '🎤'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlButton,
            isSpeakerOn ? styles.activeButton : styles.inactiveButton
          ]}
          onPress={toggleSpeaker}
        >
          <Text style={styles.controlButtonText}>
            {isSpeakerOn ? '🔊' : '🔈'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, styles.leaveButton]}
          onPress={onLeave}
        >
          <Text style={styles.controlButtonText}>📞</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  input: {
    width: '80%',
    padding: 10,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    backgroundColor: 'white',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    color: '#333',
  },
  info: {
    fontSize: 16,
    marginBottom: 10,
    color: '#666',
  },
  button: {
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    marginTop: 20,
  },
  joinButton: {
    backgroundColor: '#4CAF50',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  participantsList: {
    width: '100%',
    marginBottom: 30,
    padding: 20,
    backgroundColor: 'white',
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  participantsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  participant: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  participantName: {
    fontSize: 16,
    color: '#333',
  },
  participantStatus: {
    fontSize: 16,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 20,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 10,
  },
  activeButton: {
    backgroundColor: '#4CAF50',
  },
  inactiveButton: {
    backgroundColor: '#9E9E9E',
  },
  mutedButton: {
    backgroundColor: '#F44336',
  },
  leaveButton: {
    backgroundColor: '#F44336',
  },
  controlButtonText: {
    fontSize: 24,
    color: 'white',
  },
  audioInfo: {
    marginBottom: 20,
    padding: 10,
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    borderRadius: 8,
  },
  audioInfoText: {
    fontSize: 14,
    color: '#4CAF50',
    textAlign: 'center',
  },
});

export default AudioCallingScreen;
