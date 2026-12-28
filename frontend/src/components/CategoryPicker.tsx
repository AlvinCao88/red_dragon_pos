import { Pressable, ScrollView, Text, View } from 'react-native';
import { useText } from '../i18n';
import type { Category, Group } from '../types';
import { colors, displayFont, groups, styles } from './ui';

type Props = { categories: Category[]; selectedId?: number; onSelect: (id: number) => void };

const groupKeys = Object.keys(groups) as Group[];
const groupOf = ({ categories, selectedId }: Props) =>
  categories.find((category) => category.id === selectedId)?.group;

/** The six food groups. Choosing one opens its first category. */
export function GroupList({ vertical, ...props }: Props & { vertical?: boolean }) {
  const { t } = useText();
  const current = groupOf(props);
  const buttons = groupKeys.map((key) => {
    const { color } = groups[key];
    const on = key === current;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={t(key)}
        accessibilityState={{ selected: on }}
        onPress={() => {
          const first = props.categories.find((category) => category.group === key);
          if (first) props.onSelect(first.id);
        }}
        style={[
          { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 8 },
          vertical
            ? { flex: 1, minHeight: 76, borderLeftWidth: 6, borderColor: color }
            : { minHeight: 52, paddingHorizontal: 14, borderRadius: 6 },
          { backgroundColor: on ? color : colors.surface },
        ]}
      >
        <Text style={{ fontSize: vertical ? 20 : 17, fontFamily: displayFont, textAlign: 'center', color: on ? '#fff' : color }}>
          {t(key)}
        </Text>
      </Pressable>
    );
  });
  if (vertical) {
    return (
      <ScrollView
        style={{ width: 116, flexGrow: 0, backgroundColor: colors.surface, borderRightWidth: 1, borderColor: colors.border }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        {buttons}
      </ScrollView>
    );
  }
  return (
    <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
      {buttons}
    </ScrollView>
  );
}

/** The categories inside the chosen group. */
export function CategoryTabs(props: Props) {
  const { name } = useText();
  const group = groupOf(props);
  return (
    <View style={[styles.wrap, { gap: 8 }]}>
      {props.categories.filter((category) => category.group === group).map((category) => {
        const on = category.id === props.selectedId;
        const { color } = groups[category.group];
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => props.onSelect(category.id)}
            style={{
              minHeight: 46, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 23, borderWidth: 2,
              borderColor: color, backgroundColor: on ? color : 'transparent',
            }}
          >
            <Text style={{ fontSize: 18, fontFamily: displayFont, color: on ? '#fff' : color }}>{name(category)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CategoryPicker(props: Props) {
  return (
    <View style={{ gap: 10 }}>
      <GroupList {...props} />
      <CategoryTabs {...props} />
    </View>
  );
}
