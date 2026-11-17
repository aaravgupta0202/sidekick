import { Text, View, StyleSheet, TextInput, Alert, ScrollView, TouchableOpacity, Animated, Image } from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { StateStore, StateMessage, CompanionSummary } from '../src/state_engine/StateStore';
import { VctRenderer, VctNode } from '../src/renderer/VctRenderer';
import { WsTransport } from '../src/transport/ws/WsTransport';
import { BleTransport } from '../src/transport/BleTransport';

export default function Index() {
  const [ip, setIp] = useState('192.168.1.10');
  const [transportMode, setTransportMode] = useState<'wifi' | 'bluetooth'>('wifi');
  const [status, setStatus] = useState('Disconnected');
  // Tracks whether the current connection attempt ever actually opened, so
  // onClose (which always fires, even right after a failed attempt) can
  // tell a real disconnect apart from a connection that never succeeded —
  // without this, a failed attempt's error gets silently overwritten by
  // onClose's generic "Disconnected" a moment later.
  const hasOpenedRef = useRef(false);
  const transport = useRef<WsTransport | BleTransport>(new WsTransport());
  const store = useRef(new StateStore());
  const [vct, setVct] = useState<VctNode | null>(null);
  const [companions, setCompanions] = useState<CompanionSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
    }).start();

    const unsubscribe = store.current.subscribe(() => {
      setVct(store.current.getState());
      setCompanions(store.current.getCompanions());
      setActiveId(store.current.getActiveId());
    });
    return () => {
      unsubscribe();
      transport.current.disconnect();
    };
  }, []);

  const connect = () => {
    const targetIp = ip.trim();
    if (!targetIp) {
      Alert.alert('Missing IP', 'Enter your desktop\'s IP address first — it\'s shown on the Sidekick Engine window.');
      return;
    }
    setStatus('Connecting...');
    hasOpenedRef.current = false;
    transport.current.disconnect();
    transport.current = transportMode === 'wifi' ? new WsTransport() : new BleTransport();
    transport.current.connect(targetIp, 51337, {
      onOpen: () => {
        hasOpenedRef.current = true;
        setStatus('Connected');
      },
      onMessage: (data) => {
        try {
          const msg = JSON.parse(data) as StateMessage;
          store.current.applyMessage(msg);
        } catch (err) {
          console.error('Failed to parse incoming message', err);
        }
      },
      onClose: () => {
        setStatus(hasOpenedRef.current
          ? 'Disconnected'
          : 'Could not reach that address — check the IP and that Sidekick Desktop is running');
      },
      onError: () => {
        // onClose always follows onError for a WebSocket and gives a
        // clearer message than the browser's generic error event does —
        // this just prevents the two from racing to set status.
      },
    });
  };

  const handleIntent = (intent: any) => {
    if (!transport.current.send(intent)) {
      Alert.alert('Not Connected', 'Cannot send intent, websocket is closed.');
    }
  };

  // When there's no render area to fill (not connected, or connected but
  // still syncing), center the card in the viewport instead of pinning it
  // to the top with a big dead void below it.
  const showingRenderArea = status === 'Connected' && !!vct;

  return (
    <View style={[styles.container, !showingRenderArea && styles.containerCentered]}>
      {/* Background glow effects */}
      <View style={[styles.glowBlob, { backgroundColor: '#e0263d', top: -100, left: -50 }]} />
      <View style={[styles.glowBlob, { backgroundColor: '#ffffff', bottom: -100, right: -50, opacity: 0.06 }]} />

      <Animated.View style={[styles.headerCard, { opacity: fadeAnim }]}>
        <Image source={require('../assets/images/icon.png')} style={styles.brandMark} />
        <Text style={styles.headerTitle}>Companion Remote</Text>
        <Text style={styles.headerSubtitle}>Control your desktop tools</Text>

        <View style={styles.modeSelector}>
          <TouchableOpacity 
            style={[styles.modeBtn, transportMode === 'wifi' && styles.modeBtnActive]}
            onPress={() => setTransportMode('wifi')}
          >
            <Text style={styles.modeBtnText}>Wi-Fi</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.modeBtn, transportMode === 'bluetooth' && styles.modeBtnActive]}
            onPress={() => setTransportMode('bluetooth')}
          >
            <Text style={styles.modeBtnText}>Bluetooth</Text>
          </TouchableOpacity>
        </View>

        {transportMode === 'wifi' && (
          <View style={styles.connectionBox}>
            <View style={styles.inputWrapper}>
              <Text style={styles.inputLabel}>Desktop IP</Text>
              <TextInput
                style={styles.input}
                value={ip}
                onChangeText={setIp}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="192.168.x.x"
                placeholderTextColor="#A0ABC0"
              />
            </View>
            <TouchableOpacity style={styles.connectBtn} onPress={connect}>
              <Text style={styles.connectBtnText}>Connect</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {transportMode === 'bluetooth' && (
          <View style={styles.connectionBox}>
            <Text style={styles.inputLabel}>Experimental: the desktop side of Bluetooth pairing is still incomplete. Use Wi-Fi for now.</Text>
            <TouchableOpacity style={styles.connectBtn} onPress={connect}>
              <Text style={styles.connectBtnText}>Scan & Connect</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.statusBadge}>
          <View style={[styles.statusIndicator, { backgroundColor: status === 'Connected' ? '#38A169' : '#E53E3E' }]} />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      </Animated.View>

        {status === 'Connected' && companions.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcherScroll} contentContainerStyle={styles.switcherContainer}>
            {companions.map((c) => {
              const isActive = c.id === activeId;
              return (
                <TouchableOpacity 
                  key={c.id} 
                  style={[styles.pill, isActive ? styles.pillActive : styles.pillInactive]}
                  onPress={() => handleIntent({ intent: 'system.selectCompanion', value: c.id })}
                >
                  <Text style={[styles.pillText, isActive ? styles.pillTextActive : styles.pillTextInactive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {status === 'Connected' && vct && (
          <ScrollView style={styles.renderArea} contentContainerStyle={{ alignItems: 'center', paddingBottom: 40 }}>
            <VctRenderer node={vct} onIntent={handleIntent} />
          </ScrollView>
        )}
        
        {status === 'Connected' && !vct && (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Syncing Virtual Companion Tree...</Text>
          </View>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F19',
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: 60,
  },
  containerCentered: {
    justifyContent: 'center',
    paddingTop: 0,
  },
  glowBlob: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.15,
    filter: 'blur(60px)',
  },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 12,
    marginBottom: 14,
  },
  input: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    color: '#f8fafc',
    width: '100%',
    padding: 16,
    borderRadius: 14,
    fontSize: 18,
    textAlign: 'center',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 20,
  },
  switcherScroll: {
    flexGrow: 0,
    width: '100%',
    marginBottom: 20,
  },
  switcherContainer: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
  },
  pill: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
  },
  pillActive: {
    backgroundColor: '#e0263d',
    borderColor: '#e0263d',
    shadowColor: '#e0263d',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  pillInactive: {
    backgroundColor: 'rgba(30, 41, 59, 0.5)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  pillText: {
    fontWeight: '600',
    fontSize: 14,
  },
  pillTextActive: {
    color: '#ffffff',
  },
  pillTextInactive: {
    color: '#94a3b8',
  },
  renderArea: {
    flex: 1,
    width: '90%',
    maxWidth: 600,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 16,
  },
  headerCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    padding: 30,
    borderRadius: 24,
    width: '85%',
    maxWidth: 400,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.4,
    shadowRadius: 30,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 20,
    textAlign: 'center',
  },
  modeSelector: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 12,
    padding: 4,
    marginBottom: 25,
    width: '100%',
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  modeBtnActive: {
    backgroundColor: '#e0263d',
  },
  modeBtnText: {
    color: '#f8fafc',
    fontWeight: '600',
  },
  connectionBox: {
    width: '100%',
    alignItems: 'center',
  },
  inputWrapper: {
    width: '100%',
    marginBottom: 20,
  },
  inputLabel: {
    color: '#94a3b8',
    marginBottom: 8,
    fontSize: 14,
    textAlign: 'center',
  },
  connectBtn: {
    backgroundColor: '#e0263d',
    width: '100%',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  connectBtnText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    maxWidth: '100%',
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
    marginTop: 3,
    flexShrink: 0,
  },
  statusText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  }
});

