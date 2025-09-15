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
import { useNotifications } from './NotificationService';
import { useBackgroundCall } from './BackgroundCallService';
import { useCallControl } from './CallControlContext';

// Your backend URL where you generate JWT tokens
const BACKEND_URL = 'https://7a6b062e77b1.ngrok-free.app';
const LIVEKIT_URL = 'wss://qluworld-sample-wb8oiabf.livekit.cloud';

type User = { id: string; name: string; online: boolean };
type Seat = { occupiedBy?: User | null };
type Room = { id: string; name: string; seats: Seat[] };

interface AudioCallInterfaceProps {
  onLeave: () => void;
  roomName: string;
}

const AudioCallingScreen: React.FC = () => {
  const { sessionId, username, loading: sessionLoading, setPermissionDialogActive } = useSession();
  const { newSessionNotification } = useNotifications();
  const { 
    isCallActive: isBackgroundCallActive, 
    startCall: startBackgroundCall, 
    endCall: endBackgroundCall,
    isInitialized: isCallKeepInitialized 
  } = useBackgroundCall();
  const { endCallRef } = useCallControl();
  const [token, setToken] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);
  const [activeRoom, setActiveRoom] = useState<string>('');
  const [loadingJoin, setLoadingJoin] = useState<boolean>(false);
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState<boolean>(true);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const [rooms, setRooms] = useState<Room[]>(() => {
    return [
      {
        id: 'faith',
        name: 'Faith',
        seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })),
      },
      {
        id: 'quantum',
        name: 'Quantum',
        seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })),
      },
      {
        id: 'cosmos',
        name: 'Cosmos',
        seats: Array.from({ length: 4 }, () => ({ occupiedBy: null })),
      },
    ];
  });

  // Get room icon based on room name
  const getRoomIcon = (roomName: string): string => {
    switch (roomName) {
      case 'Faith':
        return '';
      case 'Quantum':
        return '';
      case 'Cosmos':
        return '';
      default:
        return '';
    }
  };

  // Fetch users from backend
  const fetchUsers = async () => {
    try {
      console.log('🔄 Fetching users from backend..');
      setUsersLoading(true);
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
        online: true,
      }));

      setUsers(onlineUsers);
    } catch (error) {
      console.error('❌ Failed to fetch users:', error);
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Handle real-time user list updates
  useEffect(() => {
    if (newSessionNotification) {
      if (newSessionNotification.type === 'new_session') {
        console.log('🟢 New session detected, adding user to list...');
        // Add user to the list immediately for better UX
        const newUser = {
          id: newSessionNotification.data.sessionId,
          name: newSessionNotification.data.username,
          online: true,
        };
        setUsers(prevUsers => {
          // Avoid duplicates
          const existingUser = prevUsers.find(user => user.id === newUser.id);
          if (existingUser) {
            return prevUsers;
          }
          return [...prevUsers, newUser];
        });
      } else if (newSessionNotification.type === 'session_deleted') {
        console.log('🔴 Session deleted, removing user from list...');
        const deletedUserId = newSessionNotification.data.sessionId;

        // Remove user from the list immediately
        setUsers(prevUsers =>
          prevUsers.filter(user => user.id !== deletedUserId),
        );

        // Remove user from any room seats they might be occupying
        setRooms(prevRooms => {
          const newRooms = prevRooms.map(room => ({
            ...room,
            seats: room.seats.map(seat => {
              if (seat.occupiedBy?.id === deletedUserId) {
                console.log(
                  `🪑 Removing ${seat.occupiedBy.name} from ${room.name}`,
                );
                return { ...seat, occupiedBy: null };
              }
              return seat;
            }),
          }));
          return newRooms;
        });
      }
    }
  }, [newSessionNotification]);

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

  // Register the leaveCall function with the call control context
  useEffect(() => {
    endCallRef.current = leaveCall;
  }, [endCallRef]);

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
    const newRooms = rooms.map(r => ({
      ...r,
      seats: r.seats.map(s => ({ ...s })),
    }));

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
        // Signal that permission dialog is about to show
        setPermissionDialogActive(true);
        
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message:
              'This app needs access to your microphone for audio calling.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          },
        );
        
        // Signal that permission dialog is closed
        setPermissionDialogActive(false);
        
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        // Make sure to reset the flag even if there's an error
        setPermissionDialogActive(false);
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

    // First get the token and prepare for connection
    const generatedToken = await generateToken(roomName);
    if (generatedToken) {
      setToken(generatedToken);
      setActiveRoom(roomName);
      setConnected(true);
      
      // If CallKeep is available, also start the background call for system UI
      if (isCallKeepInitialized) {
        try {
          await startBackgroundCall(roomName, username || 'Guest', roomName);
          console.log('✅ Background call started alongside LiveKit connection');
        } catch (error) {
          console.error('⚠️ Failed to start background call, but LiveKit connection is active:', error);
        }
      }
    }
  };

  // Leave the call
  const leaveCall = (): void => {
    console.log('📞 Leaving call - disconnecting from both LiveKit and background service');
    
    // Remove current user from their seat
    if (currentUser) {
      setRooms(prevRooms => {
        const newRooms = prevRooms.map(room => ({
          ...room,
          seats: room.seats.map(seat => ({
            ...seat,
            occupiedBy:
              seat.occupiedBy?.id === currentUser.id ? null : seat.occupiedBy,
          })),
        }));
        return newRooms;
      });
    }

    // Disconnect from LiveKit first
    setToken('');
    setActiveRoom('');
    setConnected(false);
    
    // Then end background call
    if (isBackgroundCallActive) {
      endBackgroundCall();
    }
  };

  if (connected || isBackgroundCallActive) {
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
                  occupiedBy:
                    seat.occupiedBy?.id === currentUser.id
                      ? null
                      : seat.occupiedBy,
                })),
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
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header Section */}
          <View style={styles.headerSection}>
            <Text style={styles.headerTitle}>Audio Rooms</Text>
            <Text style={styles.headerSubtitle}>
              Join conversations and connect with others
            </Text>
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
                keyExtractor={item => item.id}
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
                          <View
                            style={[
                              styles.avatar,
                              isSelected ? styles.avatarSelected : null,
                            ]}
                          >
                            <Text style={styles.avatarText}>
                              {getInitials(item.name)}
                            </Text>
                          </View>
                          {item.online ? (
                            <View style={styles.onlineDot} />
                          ) : null}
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
                  </View>

                  <View style={styles.seatsGrid}>
                    {room.seats.map((seat, sIdx) => {
                      const isOccupied = !!seat.occupiedBy;
                      const isSelectedUserSeat =
                        selectedUser && seat.occupiedBy?.id === selectedUser.id;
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
                              <Text
                                style={styles.seatUserName}
                                numberOfLines={1}
                              >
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
const AudioCallInterface: React.FC<AudioCallInterfaceProps> = ({
  onLeave,
  roomName,
}) => {
  const room = useRoomContext();
  const participants = useParticipants();
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState<boolean>(false);
  const [callDuration, setCallDuration] = useState<number>(0);

  // Get audio tracks for monitoring
  const audioTracks = useTracks([Track.Source.Microphone], {
    onlySubscribed: false,
  });

  // Call duration timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const toggleMicrophone = async (): Promise<void> => {
    if (!room) return;
    const nextMuted = !isMuted; // what the UI should become
    await room.localParticipant.setMicrophoneEnabled(!nextMuted); // enabled = !muted
    setIsMuted(nextMuted);
  };

  const toggleSpeaker = (): void => {
    setIsSpeakerOn(!isSpeakerOn);
    console.log('Speaker toggled:', !isSpeakerOn);
  };

  function getInitials(name: string) {
    return name.substring(0, 2).toUpperCase() || 'U';
  }

  return (
    <View style={styles.callContainer}>
      {/* Background Gradient */}
      <View style={styles.callBackgroundGradient} />
      
      {/* Floating decorative elements */}
      <View style={styles.callFloatingCircle1} />
      <View style={styles.callFloatingCircle2} />
      <View style={styles.callFloatingCircle3} />

      <SafeAreaView style={styles.callSafeArea}>
        {/* Header Section */}
        <View style={styles.callHeader}>
          <View style={styles.headerSpacer} />
          <View style={styles.roomInfoContainer}>
            <Text style={styles.callTitle}>{roomName}</Text>
            <View style={styles.callStatusContainer}>
              <View style={styles.liveDot} />
              <Text style={styles.callSubtitle}>Live • {formatDuration(callDuration)}</Text>
            </View>
          </View>
        </View>

        {/* Participants Grid */}
        <ScrollView 
          style={styles.participantsContainer}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.participantsScrollContent}
        >
          <Text style={styles.participantsTitle}>
            {participants.length} participant{participants.length !== 1 ? 's' : ''}
          </Text>
          
          <View style={styles.participantsGrid}>
            {participants.map((participant, index) => {
              const isLocal = participant.isLocal;
              const isSpeaking = participant.isSpeaking;
              const isMicEnabled = participant.isMicrophoneEnabled;
              
              return (
                <View key={participant.sid} style={styles.participantCard}>
                  <View style={[
                    styles.participantAvatarContainer,
                    isSpeaking && styles.speakingAvatarContainer
                  ]}>
                    <View style={[
                      styles.participantAvatar,
                      isSpeaking && styles.speakingAvatar
                    ]}>
                      <Text style={styles.participantAvatarText}>
                        {getInitials(participant.name || participant.identity)}
                      </Text>
                    </View>
                    
                    {/* Speaking indicator */}
                    {isSpeaking && (
                      <View style={styles.speakingIndicator}>
                        <View style={styles.soundWave1} />
                        <View style={styles.soundWave2} />
                        <View style={styles.soundWave3} />
                      </View>
                    )}
                    
                    {/* Mic status */}
                    <View style={[
                      styles.micStatusBadge,
                      isMicEnabled ? styles.micEnabledBadge : styles.micDisabledBadge
                    ]}>
                      <Text style={styles.micStatusIcon}>
                        {isMicEnabled ? '🎤' : '🔇'}
                      </Text>
                    </View>
                  </View>
                  
                  <Text style={styles.participantName} numberOfLines={1}>
                    {participant.name || participant.identity}
                    {isLocal && ' (You)'}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Audio Visualization */}
        {audioTracks.length > 0 && (
          <View style={styles.audioVisualization}>
            <View style={styles.audioWaveContainer}>
              {[...Array(20)].map((_, i) => (
                <View key={i} style={[
                  styles.audioBar,
                  { height: Math.random() * 40 + 10 }
                ]} />
              ))}
            </View>
            <Text style={styles.audioInfoText}>
              Audio quality: Excellent
            </Text>
          </View>
        )}

        {/* Control Panel */}
        <View style={styles.controlPanel}>
          <View style={styles.primaryControls}>
            <TouchableOpacity
              style={[
                styles.controlButton,
                styles.micButton,
                isMuted ? styles.mutedButton : styles.activeButton,
              ]}
              onPress={toggleMicrophone}
            >
              <Text style={styles.controlButtonText}>{isMuted ? '🔇' : '🎤'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlButton, styles.leaveButton]}
              onPress={onLeave}
            >
              <Text style={styles.controlButtonText}>📞</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.controlButton,
                styles.speakerButton,
                isSpeakerOn ? styles.activeButton : styles.inactiveButton,
              ]}
              onPress={toggleSpeaker}
            >
              <Text style={styles.controlButtonText}>
                {isSpeakerOn ? '🔊' : '🔈'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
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
    backgroundColor: '#1a1a2e',
    position: 'relative',
  },
  callBackgroundGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    backgroundColor: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  },
  callFloatingCircle1: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    top: 50,
    right: -40,
  },
  callFloatingCircle2: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(102, 126, 234, 0.1)',
    top: 200,
    left: -30,
  },
  callFloatingCircle3: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    bottom: 150,
    right: 20,
  },
  callSafeArea: {
    flex: 1,
    zIndex: 1,
  },
  callHeader: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 40,
  },
  headerSpacer: {
    height: 60,
    width: '100%',
  },
  roomInfoContainer: {
    alignItems: 'center',
    width: '100%',
  },
  callTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 8,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  callStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ade80',
    marginRight: 8,
  },
  callSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
  },
  minimizeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  minimizeButtonText: {
    fontSize: 24,
    color: 'white',
    fontWeight: 'bold',
  },
  participantsContainer: {
    flex: 1,
    paddingHorizontal: 24,
  },
  participantsScrollContent: {
    paddingBottom: 20,
  },
  participantsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
    marginTop: 20,
    marginBottom: 20,
    textAlign: 'center',
  },
  participantsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 20,
  },
  participantCard: {
    alignItems: 'center',
    marginBottom: 20,
    minWidth: 100,
  },
  participantAvatarContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  speakingAvatarContainer: {
    transform: [{ scale: 1.1 }],
  },
  participantAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  speakingAvatar: {
    borderColor: '#4ade80',
    shadowColor: '#4ade80',
    shadowOpacity: 0.5,
  },
  participantAvatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4f46e5',
  },
  speakingIndicator: {
    position: 'absolute',
    bottom: -10,
    left: '50%',
    marginLeft: -15,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  soundWave1: {
    width: 3,
    height: 8,
    backgroundColor: '#4ade80',
    borderRadius: 1.5,
  },
  soundWave2: {
    width: 3,
    height: 12,
    backgroundColor: '#4ade80',
    borderRadius: 1.5,
  },
  soundWave3: {
    width: 3,
    height: 6,
    backgroundColor: '#4ade80',
    borderRadius: 1.5,
  },
  micStatusBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  micEnabledBadge: {
    backgroundColor: '#4ade80',
  },
  micDisabledBadge: {
    backgroundColor: '#ef4444',
  },
  micStatusIcon: {
    fontSize: 10,
  },
  participantName: {
    fontSize: 14,
    color: 'white',
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 100,
  },
  audioVisualization: {
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  audioWaveContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    height: 60,
    gap: 2,
    marginBottom: 12,
  },
  audioBar: {
    width: 4,
    backgroundColor: '#4ade80',
    borderRadius: 2,
    opacity: 0.8,
  },
  audioInfoText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    fontWeight: '500',
  },
  controlPanel: {
    paddingHorizontal: 24,
    paddingBottom: 80,
    marginBottom: 20,
  },
  primaryControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 30,
    marginBottom: 20,
  },
  controlButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  micButton: {},
  speakerButton: {},
  activeButton: {
    backgroundColor: '#3b82f6',
  },
  inactiveButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  mutedButton: {
    backgroundColor: '#ef4444',
  },
  leaveButton: {
    backgroundColor: '#ef4444',
    transform: [{ rotate: '135deg' }],
  },
  controlButtonText: {
    fontSize: 28,
    color: 'white',
  },
  secondaryControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
  },
  secondaryButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  secondaryButtonText: {
    fontSize: 20,
  },
});

export default AudioCallingScreen;
