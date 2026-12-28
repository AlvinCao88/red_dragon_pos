import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, errorCode, setPin } from './src/api';
import { Button, Field, Notice, colors, displayFont, styles } from './src/components/ui';
import { emptyDraft, hasContent } from './src/draft';
import { useAction, useWide } from './src/hooks';
import { LanguageContext, useText, type Language } from './src/i18n';
import { KitchenScreen } from './src/screens/KitchenScreen';
import { MenuScreen } from './src/screens/MenuScreen';
import { OrderScreen } from './src/screens/OrderScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import type { Draft, Menu, Order } from './src/types';

const tabs = ['order', 'orders', 'kitchen', 'menu'] as const;
type Tab = (typeof tabs)[number];

/** Orders saved by an older version of the app may lack newer fields. */
const parseDrafts = (saved: string) =>
  (JSON.parse(saved) as Draft[]).map((draft) => ({
    ...draft,
    lines: draft.lines.map((line) => ({ ...line, vegetables: line.vegetables ?? [] })),
  }));

export default function App() {
  const [ready, setReady] = useState(false);
  const [fontsLoaded, fontProblem] = useFonts({ ArchivoNarrow_700Bold });
  // Never hold up taking orders for lettering: carry on in the system font.
  const [fontTooSlow, setFontTooSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setFontTooSlow(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  const [language, setLanguage] = useState<Language>('en');
  const [tab, setTab] = useState<Tab>('order');
  const [signedIn, setSignedIn] = useState(false);
  const [savedDrafts, setSavedDrafts] = useState<Draft[]>([]);

  // Each device remembers its PIN, language and screen, so the kitchen tablet reopens in the kitchen.
  useEffect(() => {
    void (async () => {
      try {
        const [pin, savedLanguage, savedTab, drafts] = await Promise.all(
          ['pin', 'language', 'tab', 'drafts'].map((key) => AsyncStorage.getItem(key)),
        );
        if (savedLanguage === 'zh') setLanguage('zh');
        const known = tabs.find((candidate) => candidate === savedTab);
        if (known) setTab(known);
        if (drafts) setSavedDrafts(parseDrafts(drafts));
        if (pin) {
          setPin(pin);
          setSignedIn(true);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signOut = useCallback(() => {
    void (async () => {
      await AsyncStorage.removeItem('pin');
      // Signing in again must resume the latest unsent orders, not those from startup.
      const drafts = await AsyncStorage.getItem('drafts');
      setSavedDrafts(drafts ? parseDrafts(drafts) : []);
      setSignedIn(false);
    })();
  }, []);

  if (!ready || !(fontsLoaded || fontProblem || fontTooSlow)) return null;
  return (
    <SafeAreaProvider>
      <LanguageContext.Provider value={language}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.lacquer }}>
          <StatusBar style="light" />
          {signedIn ? (
            <Main
              savedDrafts={savedDrafts}
              tab={tab}
              onTab={(next) => {
                setTab(next);
                void AsyncStorage.setItem('tab', next);
              }}
              onLanguage={() => {
                const next = language === 'en' ? 'zh' : 'en';
                setLanguage(next);
                void AsyncStorage.setItem('language', next);
              }}
              onSignedOut={signOut}
            />
          ) : (
            <SignIn onDone={() => setSignedIn(true)} />
          )}
        </SafeAreaView>
      </LanguageContext.Provider>
    </SafeAreaProvider>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const { t, problem: explain } = useText();
  const [value, setValue] = useState('');
  const { busy, problem, run } = useAction();
  const submit = () =>
    run(async () => {
      setPin(value);
      await api('GET', '/session');
      await AsyncStorage.setItem('pin', value);
      onDone();
    });
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <View style={[styles.card, { width: '100%', maxWidth: 380, padding: 24, gap: 16, borderWidth: 0 }]}>
        <Text style={{ fontSize: 32, fontFamily: displayFont, color: colors.lacquer }}>Food World</Text>
        {problem && <Notice text={explain(problem)} />}
        <View>
          <Field label={t('enterPin')} value={value} onChangeText={setValue} secureTextEntry
            keyboardType="number-pad" autoFocus onSubmitEditing={submit} />
        </View>
        <Button kind="primary" label={t('signIn')} disabled={busy || !value} onPress={submit} />
      </View>
    </View>
  );
}

function Main({ savedDrafts, tab, onTab, onLanguage, onSignedOut }: {
  savedDrafts: Draft[]; tab: Tab; onTab: (tab: Tab) => void; onLanguage: () => void; onSignedOut: () => void;
}) {
  const { t, language, problem: explain } = useText();
  const wide = useWide();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Kept here so switching screens never loses a half-entered order.
  const [draft, setDraft] = useState(() => savedDrafts[0] ?? emptyDraft());
  // Unsent orders set aside while items are added to an existing one, newest first.
  const [held, setHeld] = useState(() => savedDrafts.slice(1));
  const finishDraft = () => {
    setDraft(held[0] ?? emptyDraft());
    setHeld(held.slice(1));
  };
  const startAdding = (order: Order) => {
    if (draft.addingTo?.id === order.id) return;
    const earlier = held.find((other) => other.addingTo?.id === order.id);
    const others = held.filter((other) => other !== earlier);
    setHeld(hasContent(draft) ? [draft, ...others] : others);
    setDraft(earlier ?? emptyDraft(order));
  };
  // Survives the browser reloading or closing the page.
  useEffect(() => {
    void AsyncStorage.setItem('drafts', JSON.stringify([draft, ...held]));
  }, [draft, held]);

  const loadMenu = useCallback(async () => {
    try {
      setMenu(await api<Menu>('GET', '/menu'));
      setProblem(null);
    } catch (error) {
      const code = errorCode(error);
      if (code === 'wrong_pin' || code === 'pin_required') onSignedOut();
      else setProblem(code);
    }
  }, [onSignedOut]);

  // Picks up prices and sold-out dishes changed on another device.
  useEffect(() => {
    void loadMenu();
    const timer = setInterval(loadMenu, 15_000);
    return () => clearInterval(timer);
  }, [loadMenu, tab]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ backgroundColor: colors.lacquer }}>
        <View style={[styles.row, { gap: wide ? 8 : 2, paddingHorizontal: wide ? 14 : 6, paddingTop: 8 }]}>
          {wide && (
            <Text style={{ fontSize: 28, fontFamily: displayFont, color: '#fff', marginRight: 24, marginBottom: 8 }}>
              Food World
            </Text>
          )}
          {tabs.map((candidate) => {
            const on = tab === candidate;
            const color = on ? colors.lacquer : '#fff';
            return (
              <Pressable
                key={candidate}
                accessibilityRole="button"
                accessibilityLabel={t(candidate)}
                accessibilityState={{ selected: on }}
                onPress={() => onTab(candidate)}
                style={{
                  alignItems: 'center', justifyContent: 'center', minHeight: 54, flex: wide ? undefined : 1, paddingHorizontal: wide ? 18 : 2,
                  borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: on ? colors.background : 'transparent',
                }}
              >
                <Text numberOfLines={1} style={{ fontSize: wide ? 20 : 17, fontFamily: displayFont, color }}>{t(candidate)}</Text>
              </Pressable>
            );
          })}
          {wide && <View style={{ flex: 1 }} />}
          <Pressable
            accessibilityRole="button"
            onPress={onLanguage}
            style={{ minHeight: 54, minWidth: 54, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 17, fontFamily: displayFont, color: '#fff' }}>{language === 'en' ? '中文' : 'English'}</Text>
          </Pressable>
        </View>
      </View>
      {problem && <Notice text={explain(problem)} />}
      {tab === 'orders' && (
        <OrdersScreen
          onAddItems={(order) => {
            startAdding(order);
            onTab('order');
          }}
        />
      )}
      {tab === 'kitchen' && <KitchenScreen />}
      {menu && tab === 'order' && <OrderScreen menu={menu} onMenu={setMenu} draft={draft} setDraft={setDraft} onFinish={finishDraft} refreshMenu={loadMenu} />}
      {menu && tab === 'menu' && <MenuScreen menu={menu} onMenu={setMenu} />}
      {!menu && (tab === 'order' || tab === 'menu') && (
        <View style={{ padding: 40, gap: 16, alignItems: 'center' }}>
          <Text style={styles.text}>{t('loading')}</Text>
          {problem && <Button label={t('retry')} onPress={loadMenu} />}
        </View>
      )}
    </View>
  );
}
