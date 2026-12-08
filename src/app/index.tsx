import { useEffect, useState } from 'react';
import {
  Button,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../../lib/supabase';

type Note = {
  id: string;
  content: string;
};

// Pretvara korisničko ime u interni email format za Supabase Auth
function toInternalEmail(username: string) {
  const clean = username.trim().toLowerCase().replace(/\s+/g, '');
  return `${clean}@notes.app`;
}

// Vadi čisto korisničko ime iz emaila za prikaz na ekranu
function getDisplayUsername(email?: string) {
  if (!email) return 'Korisnik';
  return email.split('@')[0];
}

export default function Index() {
  // Stanja za korisnika i autentifikaciju
  const [userId, setUserId] = useState<string | null>(null);
  const [currentUsername, setCurrentUsername] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Stanja za bilješke
  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [notesLoading, setNotesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Provjeri postoji li već aktivna sesija pri pokretanju
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user) {
        setUserId(user.id);
        setCurrentUsername(getDisplayUsername(user.email));
      }
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user;
        if (user) {
          setUserId(user.id);
          setCurrentUsername(getDisplayUsername(user.email));
        } else {
          setUserId(null);
          setCurrentUsername('');
          setNotes([]);
        }
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Učitaj bilješke čim se korisnik prijavi
  useEffect(() => {
    if (!userId) return;

    let active = true;
    async function loadNotes() {
      setNotesLoading(true);
      setMessage('');
      try {
        const { data, error } = await supabase
          .from('notes')
          .select('id, content')
          .eq('user_id', userId);

        if (error) throw error;
        if (active) {
          setNotes(data ?? []);
        }
      } catch (error) {
        if (active) {
          setMessage(
            error instanceof Error
              ? error.message
              : 'Učitavanje bilješki nije uspjelo.'
          );
        }
      } finally {
        if (active) setNotesLoading(false);
      }
    }

    loadNotes();
    return () => {
      active = false;
    };
  }, [userId]);

  // Prijava ili registracija korisnika
  async function handleAuth() {
    const cleanUser = usernameInput.trim();
    if (!cleanUser || !passwordInput) {
      setMessage('Unesi korisničko ime i lozinku.');
      return;
    }
    if (passwordInput.length < 6) {
      setMessage('Lozinka mora imati najmanje 6 znakova.');
      return;
    }

    setAuthLoading(true);
    setMessage('');
    const email = toInternalEmail(cleanUser);

    try {
      if (isRegisterMode) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: passwordInput,
        });
        if (error) throw error;

        if (!data.session) {
          setMessage(
            'Račun je stvoren! Isključi "Confirm email" u Supabaseu ili se sada prijavi.'
          );
          setIsRegisterMode(false);
        } else {
          setUsernameInput('');
          setPasswordInput('');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: passwordInput,
        });
        if (error) {
          throw new Error('Pogrešno korisničko ime ili lozinka.');
        }
        setUsernameInput('');
        setPasswordInput('');
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Greška pri prijavi.'
      );
    } finally {
      setAuthLoading(false);
    }
  }

  // Odjava korisnika
  async function handleLogout() {
    setMessage('');
    await supabase.auth.signOut();
  }

  // Spremanje nove bilješke
  async function saveNote() {
    const text = content.trim();
    if (!text || !userId || saving) return;

    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase
        .from('notes')
        .insert({
          content: text,
          user_id: userId,
        })
        .select('id, content')
        .single();

      if (error) throw error;
      setNotes((previous) => [data, ...previous]);
      setContent('');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Spremanje bilješke nije uspjelo.'
      );
    } finally {
      setSaving(false);
    }
  }

  // EKRAN 1: Prijava / Registracija ako korisnik nije prijavljen
  if (!userId) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.heading}>
          {isRegisterMode ? 'Registracija' : 'Prijava'}
        </Text>
        <Text style={styles.subtitle}>
          {isRegisterMode
            ? 'Napravi novi račun za svoje bilješke'
            : 'Prijavi se za pristup svojim bilješkama'}
        </Text>

        <TextInput
          style={styles.authInput}
          placeholder="Korisničko ime"
          placeholderTextColor="#777"
          value={usernameInput}
          onChangeText={setUsernameInput}
          autoCapitalize="none"
          editable={!authLoading}
        />

        <TextInput
          style={styles.authInput}
          placeholder="Lozinka (min. 6 znakova)"
          placeholderTextColor="#777"
          value={passwordInput}
          onChangeText={setPasswordInput}
          secureTextEntry
          editable={!authLoading}
        />

        <Button
          title={
            authLoading
              ? 'Pričekaj...'
              : isRegisterMode
                ? 'Registriraj se'
                : 'Prijavi se'
          }
          onPress={handleAuth}
          disabled={authLoading}
        />

        <TouchableOpacity
          style={styles.switchButton}
          onPress={() => {
            setIsRegisterMode(!isRegisterMode);
            setMessage('');
          }}
        >
          <Text style={styles.switchText}>
            {isRegisterMode
              ? 'Već imaš račun? Prijavi se'
              : 'Nemaš račun? Registriraj se'}
          </Text>
        </TouchableOpacity>

        {!!message && <Text style={styles.error}>{message}</Text>}
      </ScrollView>
    );
  }

  // EKRAN 2: Bilješke prijavljenog korisnika
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.heading}>Moje bilješke</Text>
          <Text style={styles.userLabel}>Korisnik: {currentUsername}</Text>
        </View>
        <Button title="Odjava" color="#dc2626" onPress={handleLogout} />
      </View>

      {notesLoading ? (
        <Text>Učitavanje bilješki...</Text>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Napiši bilješku..."
            placeholderTextColor="#777"
            value={content}
            onChangeText={setContent}
            multiline
            editable={!saving}
          />

          <Button
            title={saving ? 'Spremanje...' : 'Spremi bilješku'}
            onPress={saveNote}
            disabled={!content.trim() || saving}
          />

          <Text style={styles.subheading}>Spremljene bilješke</Text>

          {notes.length === 0 && (
            <Text>Nema bilješki. Napiši prvu bilješku iznad.</Text>
          )}

          {notes.map((note) => (
            <View key={note.id} style={styles.note}>
              <Text style={styles.noteText}>{note.content}</Text>
            </View>
          ))}
        </>
      )}

      {!!message && <Text style={styles.error}>{message}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingTop: 50,
    gap: 16,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 15,
    color: '#555',
    marginBottom: 4,
  },
  userLabel: {
    fontSize: 14,
    color: '#475569',
    marginTop: 2,
  },
  subheading: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 12,
  },
  authInput: {
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#111',
  },
  input: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    textAlignVertical: 'top',
    backgroundColor: '#fff',
    color: '#111',
  },
  switchButton: {
    marginTop: 8,
    alignItems: 'center',
  },
  switchText: {
    color: '#2563eb',
    fontSize: 15,
    fontWeight: '500',
  },
  note: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  noteText: {
    fontSize: 16,
    color: '#111',
  },
  error: {
    color: '#b91c1c',
  },
});
