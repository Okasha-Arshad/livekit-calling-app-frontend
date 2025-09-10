import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  PermissionsAndroid,
  Platform,
  FlatList,
  ScrollView,
  ActivityIndicator,
  SafeAreaView,
  Pressable,
} from 'react-native';
import {
  LiveKitRoom,
  useRoomContext,
  useParticipants,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import { useSession } from './SessionContext';

// Your backend URL where you generate JWT tokens
const BACKEND_URL = 'http://192.168.18.19:3000';
const LIVEKIT_URL = 'wss://qluworld-sample-wb8oiabf.livekit.cloud';

type User = { id: string; name: string; online: boolean };
type Seat = { occupiedBy?: User | null };
type Room = { id: string; name: string; seats: Seat[] };

interface AudioCallInterfaceProps {
  onLeave: () => void;
  roomName: string;
}

const AudioCallingScreen: React.FC = () => {
  const { sessionId, username, loading: sessionLoading } = useSession();
  const [token, setToken] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);
  const [activeRoom, setActiveRoom] = useState<string>('');
  const [loadingJoin, setLoadingJoin] = useState<boolean>(false);
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState<boolean>(true);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const [rooms, setRooms] = useState<Room[]>(() => {
    return [
      { id: 'room-1', name: 'General Chat', seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })) },
      { id: 'room-2', name: 'Music Room', seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })) },
      { id: 'room-3', name: 'Study Hall', seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })) },
    ];
  });

  // Get room icon based on room name
  const getRoomIcon = (roomName: string): string => {
    switch (roomName) {
      case 'General Chat':
        return '💬';
      case 'Music Room':
        return '🎵';
      case 'Study Hall':
        return '📚';
      default:
        return '🎵';
    }
  };

  // Fetch users from backend
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        console.log('🔄 Fetching users from backend..');
        const response = await fetch(`${BACKEND_URL}/v1/sessions`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const allSessions = await response.json();
        console.log('✅ All users fetched:', allSessions);
        
        const onlineUsers = allSessions.map((session: any) => ({
          id: session.id.toString(),
          name: session.username,
          online: true
        }));
        
        setUsers(onlineUsers);
      } catch (error) {
        console.error('❌ Failed to fetch users:', error);
        setUsers([]);
      } finally {
        setUsersLoading(false);
      }
    };
    
    fetchUsers();
  }, []);

  const currentUser = useMemo(() => {
    if (sessionLoading || !sessionId || !username) return null;
    return { id: sessionId.toString(), name: username, online: true };
  }, [sessionId, username, sessionLoading]);

  const avatarListData = useMemo(() => {
    if (!currentUser) return users;
    return [currentUser, ...users.filter(u => u.id !== currentUser.id)];
  }, [currentUser, users]);

  // Set current user as selected user when available
  useEffect(() => {
    if (currentUser && !selectedUser) {
      setSelectedUser(currentUser);
    }
  }, [currentUser, selectedUser]);

  function getInitials(name: string) {
    return name.substring(0, 2).toUpperCase() || 'U';
  }

  // Handle seat selection
  const handleSeatPress = async (roomIndex: number, seatIndex: number) => {
    if (!selectedUser) return;

    // Find current seat of selected user
    let currentRoomIndex = -1;
    let currentSeatIndex = -1;
    
    for (let r = 0; r < rooms.length; r++) {
      for (let s = 0; s < rooms[r].seats.length; s++) {
        if (rooms[r].seats[s].occupiedBy?.id === selectedUser.id) {
          currentRoomIndex = r;
          currentSeatIndex = s;
          break;
        }
      }
      if (currentRoomIndex !== -1) break;
    }

    const targetSeat = rooms[roomIndex].seats[seatIndex];
    
    // Check if seat is occupied by someone else
    if (targetSeat.occupiedBy && targetSeat.occupiedBy.id !== selectedUser.id) {
      return;
    }

    // Check if user is already in this seat
    if (currentRoomIndex === roomIndex && currentSeatIndex === seatIndex) {
      return;
    }

    // Update room state
    const newRooms = rooms.map(r => ({ ...r, seats: r.seats.map(s => ({ ...s })) }));
    
    // Remove user from current seat if any
    if (currentRoomIndex !== -1 && currentSeatIndex !== -1) {
      newRooms[currentRoomIndex].seats[currentSeatIndex].occupiedBy = null;
    }
    
    // Add user to new seat
    newRooms[roomIndex].seats[seatIndex].occupiedBy = { ...selectedUser };
    setRooms(newRooms);

    // If it's the current user, join the audio call
    if (selectedUser.id === currentUser?.id) {
      await joinRoom(rooms[roomIndex].id);
    }
  };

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
  const generateToken = async (roomName: string): Promise<string | null> => {
    if (!sessionId || !username) {
      Alert.alert('Error', 'Session not ready. Please wait.');
      return null;
    }

    try {
      setLoadingJoin(true);
      const response = await fetch(`${BACKEND_URL}/v1/livekit/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomName: roomName,
          userId: String(sessionId),
          displayName: username,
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
      setLoadingJoin(false);
    }
  };

  // Join the audio call
  const joinRoom = async (roomName: string): Promise<void> => {
    const hasPermission = await requestMicrophonePermission();
    if (!hasPermission) {
      Alert.alert('Permission Denied', 'Microphone permission is required');
      return;
    }

    const generatedToken = await generateToken(roomName);
    if (generatedToken) {
      setToken(generatedToken);
      setActiveRoom(roomName);
      setConnected(true);
    }
  };

  // Leave the call
  const leaveCall = (): void => {
    // Remove current user from their seat
    if (currentUser) {
      setRooms(prevRooms => {
        const newRooms = prevRooms.map(room => ({
          ...room,
          seats: room.seats.map(seat => ({
            ...seat,
            occupiedBy: seat.occupiedBy?.id === currentUser.id ? null : seat.occupiedBy
          }))
        }));
        return newRooms;
      });
    }
    
    setToken('');
    setActiveRoom('');
    setConnected(false);
  };

  if (connected) {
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
          
          // Remove current user from their seat when disconnected
          if (currentUser) {
            setRooms(prevRooms => {
              const newRooms = prevRooms.map(room => ({
                ...room,
                seats: room.seats.map(seat => ({
                  ...seat,
                  occupiedBy: seat.occupiedBy?.id === currentUser.id ? null : seat.occupiedBy
                }))
              }));
              return newRooms;
            });
          }
          
          setConnected(false);
        }}
        onError={(error: Error) => {
          console.error('Room error:', error);
          Alert.alert('Connection Error', error.message);
        }}
      >
        <AudioCallInterface onLeave={leaveCall} roomName={activeRoom} />
      </LiveKitRoom>
    );
  }

  return (
    <View style={styles.container}>
      {/* Background Gradient */}
      <View style={styles.backgroundGradient} />
      
      {/* Floating decorative elements */}
      <View style={styles.floatingCircle1} />
      <View style={styles.floatingCircle2} />
      <View style={styles.floatingCircle3} />
      <View style={styles.floatingCircle4} />

      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Section */}
          <View style={styles.headerSection}>
            <Text style={styles.headerTitle}>Audio Rooms</Text>
            <Text style={styles.headerSubtitle}>Join conversations and connect with others</Text>
          </View>

          {/* Online Users Section */}
          <View style={styles.sectionContainer}>
            {usersLoading || sessionLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#4CAF50" />
                <Text style={styles.loadingText}>Loading users...</Text>
              </View>
            ) : (
              <FlatList
                data={avatarListData}
                keyExtractor={(item) => item.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                renderItem={({ item }) => {
                  const isCurrentUser = item.id === currentUser?.id;
                  const isSelected = item.id === selectedUser?.id;
                  return (
                    <Pressable onPress={() => setSelectedUser(item)}>
                      <View style={styles.card}>
                        <View style={styles.avatarWrapper}>
                          <View style={[styles.avatar, isSelected ? styles.avatarSelected : null]}>
                            <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
                          </View>
                          {item.online ? <View style={styles.onlineDot} /> : null}
                        </View>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.name} {isCurrentUser ? '(You)' : ''}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>

          {/* Rooms Section */}
          <View style={styles.roomsSection}>
            {rooms.map((room, rIdx) => {
              return (
                <View key={room.id} style={styles.roomContainer}>
                  <View style={styles.roomHeader}>
                    <View style={styles.roomTitleContainer}>
                      <Text style={styles.roomTitle}>{room.name}</Text>
                    </View>
                    <View style={styles.roomIcon}>
                      <Text style={styles.roomIconText}>{getRoomIcon(room.name)}</Text>
                    </View>
                  </View>
                  
                  <View style={styles.seatsGrid}>
                    {room.seats.map((seat, sIdx) => {
                      const isOccupied = !!seat.occupiedBy;
                      const isSelectedUserSeat = selectedUser && seat.occupiedBy?.id === selectedUser.id;
                      return (
                        <Pressable
                          key={`${room.id}-seat-${sIdx}`}
                          onPress={() => handleSeatPress(rIdx, sIdx)}
                          style={({ pressed }) => [
                            styles.seat,
                            isOccupied ? styles.seatOccupied : styles.seatEmpty,
                            pressed ? styles.seatPressed : null,
                            isSelectedUserSeat ? styles.seatSelected : null,
                          ]}
                        >
                          {isOccupied ? (
                            <View style={styles.seatContent}>
                              <View style={styles.seatAvatar}>
                                <Text style={styles.seatAvatarText}>
                                  {getInitials(seat.occupiedBy?.name || '')}
                                </Text>
                              </View>
                              <Text style={styles.seatUserName} numberOfLines={1}>
                                {seat.occupiedBy?.name}
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.emptySeatContent}>
                              <Text style={styles.plus}>+</Text>
                              <Text style={styles.joinText}>Join</Text>
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

// Component for the audio call interface
const AudioCallInterface: React.FC<AudioCallInterfaceProps> = ({ onLeave, roomName }) => {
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
    <View style={styles.callContainer}>
      <View style={styles.callHeader}>
        <Text style={styles.callTitle}>{roomName}</Text>
        <Text style={styles.callSubtitle}>Audio Call Active</Text>
      </View>
      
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
            {isMuted ? '🔇' : '��'}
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

const AVATAR_SIZE = 72;
const DOT_SIZE = 14;
const ROOM_HEIGHT = 120;
const SEAT_AVATAR = 36;

const styles = StyleSheet.create({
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
    backgroundColor: '#4f46e5',
  },
  floatingCircle1: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    top: 100,
    right: -20,
  },
  floatingCircle2: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(79, 70, 229, 0.15)',
    top: 200,
    left: -10,
  },
  floatingCircle3: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    top: 300,
    right: 30,
  },
  floatingCircle4: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    top: 400,
    left: -30,
  },
  safeArea: {
    flex: 1,
    zIndex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  headerSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  headerSubtitle: {
    fontSize: 18,
    color: 'rgba(255, 255, 255, 0.9)',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sectionContainer: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  listContent: {
    paddingHorizontal: 4,
  },
  card: {
    alignItems: 'center',
    marginRight: 16,
    width: AVATAR_SIZE + 20,
  },
  avatarWrapper: {
    position: 'relative',
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  avatarSelected: {
    borderWidth: 3,
    borderColor: '#4CAF50',
    shadowColor: '#4CAF50',
    shadowOpacity: 0.4,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4f46e5',
  },
  onlineDot: {
    position: 'absolute',
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: '#4CAF50',
    top: AVATAR_SIZE * 0.15 - DOT_SIZE / 2,
    right: AVATAR_SIZE * 0.15 - DOT_SIZE / 2,
    borderWidth: 2,
    borderColor: 'white',
    zIndex: 1,
  },
  name: {
    marginTop: 8,
    maxWidth: AVATAR_SIZE + 20,
    fontSize: 12,
    color: 'white',
    textAlign: 'center',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: '600',
  },
  roomsSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  roomContainer: {
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  roomHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  roomTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  roomTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e293b',
  },
  roomIcon: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
    backgroundColor: '#f0f9ff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4f46e5',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  roomIconText: {
    fontSize: 22,
  },
  seatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  seat: {
    width: '48%',
    height: ROOM_HEIGHT / 2,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  seatEmpty: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  seatOccupied: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  seatSelected: {
    borderColor: '#4f46e5',
    borderWidth: 3,
    backgroundColor: '#eff6ff',
  },
  seatPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.95 }],
  },
  plus: {
    fontSize: 24,
    color: '#94a3b8',
    fontWeight: 'bold',
  },
  joinText: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '500',
  },
  emptySeatContent: {
    alignItems: 'center',
  },
  seatContent: {
    alignItems: 'center',
  },
  seatAvatar: {
    width: SEAT_AVATAR,
    height: SEAT_AVATAR,
    borderRadius: SEAT_AVATAR / 2,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  seatAvatarText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#374151',
  },
  seatUserName: {
    fontSize: 10,
    color: '#374151',
    maxWidth: '90%',
    textAlign: 'center',
    fontWeight: '500',
  },
  callContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f8fafc',
  },
  callHeader: {
    alignItems: 'center',
    marginBottom: 30,
  },
  callTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#1e293b',
  },
  callSubtitle: {
    fontSize: 16,
    color: '#64748b',
  },
  participantsList: {
    width: '100%',
    marginBottom: 30,
    padding: 20,
    backgroundColor: 'white',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  participantsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#1e293b',
  },
  participant: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  participantName: {
    fontSize: 16,
    color: '#374151',
    fontWeight: '500',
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
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  activeButton: {
    backgroundColor: '#3b82f6',
  },
  inactiveButton: {
    backgroundColor: '#9ca3af',
  },
  mutedButton: {
    backgroundColor: '#ef4444',
  },
  leaveButton: {
    backgroundColor: '#ef4444',
  },
  controlButtonText: {
    fontSize: 28,
    color: 'white',
  },
  audioInfo: {
    marginBottom: 20,
    padding: 16,
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  audioInfoText: {
    fontSize: 14,
    color: '#0369a1',
    textAlign: 'center',
    fontWeight: '500',
  },
});

export default AudioCallingScreen;
