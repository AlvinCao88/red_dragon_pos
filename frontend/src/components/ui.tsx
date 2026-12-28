import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { useText } from '../i18n';
import type { Group } from '../types';

// Lacquer red for the restaurant, jade for "go", ink for "chosen". Food groups each
// own a colour, so staff can find a section without reading.
export const colors = {
  background: '#e9ecea',
  surface: '#ffffff',
  border: '#cfd5d1',
  text: '#1b1a18',
  muted: '#59615c',
  lacquer: '#961a15',
  lacquerDark: '#74110d',
  brass: '#f0b93a',
  primary: '#961a15',
  good: '#0f6447',
  goodSoft: '#dcefe6',
  warning: '#7d4a00',
  warningSoft: '#fcebc8',
};

export const groups: Record<Group, { color: string; tint: string }> = {
  starters: { color: '#a84a08', tint: '#fbe9db' },
  rice_noodles: { color: '#7a5d00', tint: '#f8efc9' },
  meat_seafood: { color: '#9b1d3a', tint: '#fae2e7' },
  vegetables: { color: '#2b6b2f', tint: '#e0f1de' },
  specials: { color: '#64368a', tint: '#eee4f6' },
  drinks: { color: '#17598a', tint: '#dfedf7' },
};

/** Narrow signage lettering for names, numbers and buttons; Chinese falls back to the system font. */
export const displayFont = 'ArchivoNarrow_700Bold';

type ButtonProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'good' | 'danger' | 'dangerFilled';
  selected?: boolean;
  disabled?: boolean;
  grow?: boolean;
};

export function Button({ label, onPress, kind = 'plain', selected, disabled, grow }: ButtonProps) {
  const fill = selected
    ? colors.text
    : { primary: colors.good, good: colors.good, dangerFilled: colors.lacquer, plain: '', danger: '' }[kind];
  const filled = fill !== '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled && { backgroundColor: fill, borderColor: fill },
        grow && { flex: 1 },
        (pressed || disabled) && { opacity: 0.5 },
      ]}
    >
      <Text
        style={[styles.buttonText, filled && { color: '#fff' }, kind === 'danger' && { color: colors.primary }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Destructive actions ask first, in a dialog that stays until it is answered. */
export function ConfirmButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { t } = useText();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button kind="danger" disabled={disabled} label={label} onPress={() => setAsking(true)} />
      {asking && (
        <Modal transparent animationType="fade" onRequestClose={() => setAsking(false)}>
          <View style={styles.backdrop}>
            <View style={[styles.sheet, { maxWidth: 420, padding: 24, gap: 20, backgroundColor: colors.surface }]}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.title, { fontSize: 26 }]}>{label}?</Text>
                <Text style={styles.text}>{t('cannotUndo')}</Text>
              </View>
              <View style={styles.row}>
                <Button grow label={t('no')} onPress={() => setAsking(false)} />
                <Button
                  grow
                  kind="dangerFilled"
                  label={t('yes')}
                  onPress={() => {
                    setAsking(false);
                    onPress();
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 120, gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} {...input} />
    </View>
  );
}

export function Notice({ text, good }: { text: string; good?: boolean }) {
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: good ? colors.goodSoft : colors.warningSoft }]}
    >
      <Text style={{ color: good ? colors.good : colors.warning, fontSize: 16, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Badge({ text, tone }: { text: string; tone: 'good' | 'warning' | 'muted' }) {
  const [background, color] = {
    good: [colors.goodSoft, colors.good],
    warning: [colors.warningSoft, colors.warning],
    muted: [colors.background, colors.muted],
  }[tone];
  return (
    <Text style={[styles.badge, { backgroundColor: background, color }]}>{text}</Text>
  );
}

/** Covers the screen while an order is being sent, so nothing can be tapped and lost. */
export function Blocker({ text }: { text: string }) {
  return (
    <Modal transparent>
      <View style={styles.backdrop}>
        <Text accessibilityRole="alert" style={[styles.card, styles.title, { padding: 24 }]}>{text}</Text>
      </View>
    </Modal>
  );
}

export function Sheet({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const { t } = useText();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.title}>{title}</Text>
            <Button label={t('close')} onPress={onClose} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: 16, gap: 16 }}
          >
            {children}
          </ScrollView>
          {footer && <View style={styles.sheetFooter}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  button: {
    minHeight: 50, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 6, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 18, fontFamily: displayFont, color: colors.text, textAlign: 'center' },
  label: { fontSize: 16, color: colors.muted, fontFamily: displayFont },
  input: {
    minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 6, paddingHorizontal: 12,
    fontSize: 16, backgroundColor: colors.surface, color: colors.text,
  },
  notice: { padding: 12, borderRadius: 10 },
  badge: { fontSize: 14, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, overflow: 'hidden' },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,16,14,0.6)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  sheet: { width: '100%', maxWidth: 680, maxHeight: '94%', backgroundColor: colors.background, borderRadius: 10, overflow: 'hidden' },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, paddingLeft: 16,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border,
  },
  sheetFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  title: { fontSize: 22, fontFamily: displayFont, color: colors.text, flexShrink: 1 },
  text: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, gap: 8 },
  empty: { fontSize: 18, color: colors.muted, textAlign: 'center', padding: 40 },
});
