import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, PermissionsAndroid,
} from 'react-native';
import Peer from 'peerjs';
import { mediaDevices, RTCView, MediaStream } from 'react-native-webrtc';

const ADMIN_PASSWORD = 'szeretlekszava';
const CHILD_PEER_ID = 'capchat-gyerek-szoba-2024';

export default function App() {
  const [role, setRole] = useState('none');
  const [nick, setNick] = useState('');

  if (role === 'child') return <ChildScreen nickname={nick} />;
  if (role === 'parent') return <ParentScreen />;

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={s.bigTitle}>CapChat</Text>
      <Text style={s.sub}>Írd be a jelszót (szülő) vagy a beceneved (gyerek)</Text>
      <TextInput
        style={s.input}
        placeholder="Jelszó vagy becenév..."
        placeholderTextColor="#64748b"
        autoCapitalize="none"
        autoCorrect={false}
        value={nick}
        onChangeText={setNick}
      />
      <TouchableOpacity
        style={s.btn}
        onPress={() => {
          const v = nick.trim();
          if (!v) return;
          setRole(v === ADMIN_PASSWORD ? 'parent' : 'child');
        }}
      >
        <Text style={s.btnTxt}>Folytatás</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

function ChildScreen({ nickname }) {
  const [status, setStatus] = useState('Kapcsolódás...');
  const peerRef = useRef(null);
  const screenStreamRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (Platform.OS === 'android') {
        try {
          await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          ]);
        } catch (e) {}
      }

      const peer = new Peer(CHILD_PEER_ID, { debug: 1 });
      peerRef.current = peer;

      peer.on('open', () => {
        if (!cancelled) setStatus('Készen áll – várjuk a szülőt ✔');
      });

      peer.on('call', async (call) => {
        try {
          const stream = await mediaDevices.getDisplayMedia({ video: true, audio: false });
          screenStreamRef.current = stream;
          call.answer(stream);
          setStatus('Képernyő megosztva ✔');
          call.on('close', () => {
            stream.getTracks().forEach((t) => t.stop());
            setStatus('A hívás véget ért.');
          });
        } catch (e) {
          setStatus('Képernyő engedély megtagadva.');
        }
      });

      peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          setTimeout(() => peer.reconnect(), 2000);
        }
      });
    })();

    return () => {
      cancelled = true;
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.destroy();
    };
  }, []);

  return (
    <View style={s.root}>
      <ActivityIndicator size="large" color="#4ade80" />
      <Text style={s.bigTitle}>CapChat</Text>
      <Text style={s.sub}>Szia, {nickname || 'barátunk'}!</Text>
      <Text style={[s.status, { color: '#4ade80' }]}>{status}</Text>
      <Text style={s.hint}>Az Android értesítésben látod, ha a képernyő meg van osztva.</Text>
    </View>
  );
}

function ParentScreen() {
  const [connected, setConnected] = useState(false);
  const [stream, setStream] = useState(null);
  const [err, setErr] = useState('');
  const peerRef = useRef(null);
  const callRef = useRef(null);

  const connect = () => {
    setErr('');
    const peer = new Peer({ debug: 1 });
    peerRef.current = peer;

    peer.on('open', () => {
      const call = peer.call(CHILD_PEER_ID, new MediaStream());
      callRef.current = call;
      call.on('stream', (remote) => { setStream(remote); setConnected(true); });
      call.on('close', () => { setConnected(false); setStream(null); });
    });

    peer.on('error', () => setErr('Nem sikerült elérni a gyereket. Próbáld újra.'));
  };

  useEffect(() => {
    connect();
    return () => { callRef.current?.close?.(); peerRef.current?.destroy(); };
  }, []);

  return (
    <View style={s.videoRoot}>
      {stream ? (
        <RTCView streamURL={stream.toURL()} style={s.video} objectFit="contain" />
      ) : (
        <View style={s.root}>
          <Text style={s.bigTitle}>CapChat</Text>
          <Text style={s.sub}>{err || 'Csatlakozás a gyerekhez...'}</Text>
          <TouchableOpacity style={s.btn} onPress={connect}>
            <Text style={s.btnTxt}>Újrapróbálás</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={s.bar}>
        <Text style={s.barTxt}>{connected ? '● Élő képernyő' : '○ Keresés...'}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#0f172a' },
  videoRoot: { flex: 1, backgroundColor: '#000' },
  video: { flex: 1, backgroundColor: '#000' },
  bigTitle: { fontSize: 40, fontWeight: '900', color: '#fff', letterSpacing: 1 },
  sub: { fontSize: 15, color: '#94a3b8', textAlign: 'center', marginTop: 8, marginBottom: 28 },
  input: { backgroundColor: '#1e293b', color: '#fff', padding: 14, borderRadius: 10, fontSize: 16, width: '100%', maxWidth: 320 },
  btn: { backgroundColor: '#3b82f6', padding: 16, borderRadius: 10, marginTop: 16, width: '100%', maxWidth: 320 },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  status: { fontSize: 16, marginTop: 24, textAlign: 'center' },
  hint: { fontSize: 12, color: '#64748b', textAlign: 'center', marginTop: 24, maxWidth: 320 },
  bar: { position: 'absolute', bottom: 24, alignSelf: 'center', backgroundColor: 'rgba(30,41,59,0.9)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  barTxt: { color: '#fff', fontSize: 13 },
});
