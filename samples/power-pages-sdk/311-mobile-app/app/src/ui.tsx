import React, {useEffect} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, {Circle, Path, Rect} from 'react-native-svg';
import {STATUS} from './services/api';

export const colors = {
  bg: '#F4F3EF',
  card: '#FFFFFF',
  ink: '#121826',
  muted: '#667085',
  faint: '#98A2B3',
  line: '#E7E5DF',
  navy: '#0F2742',
  navySoft: '#1B3A5C',
  accent: '#0F2742',
  signal: '#F2A93B',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
};

export const type = StyleSheet.create({
  display: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  body: {fontSize: 15, color: colors.ink, lineHeight: 22},
  muted: {fontSize: 13, color: colors.muted, lineHeight: 18},
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
});

// ---------------------------------------------------------------------------
// Icons: simple 24px line icons drawn with react-native-svg.

const ICONS: Record<string, React.ReactNode> = {
  home: (
    <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  ),
  tree: (
    <>
      <Path d="M12 2 6 10h3l-4 6h14l-4-6h3z" />
      <Path d="M12 16v6" />
    </>
  ),
  cone: (
    <>
      <Path d="M10 3h4l5.5 17h-15z" />
      <Path d="M8.2 9h7.6M6.6 14.5h10.8M3 21h18" />
    </>
  ),
  trash: (
    <>
      <Path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15" />
      <Path d="M10 11v6M14 11v6" />
    </>
  ),
  light: (
    <>
      <Path d="M7 21V7a4 4 0 0 1 4-4h3" />
      <Path d="M12.5 3h5l1.5 4h-8z" />
      <Path d="M4 21h6M15 10v2M18.5 9.5l1 1.5M11.5 9.5l-1 1.5" />
    </>
  ),
  droplet: (
    <Path d="M12 2.7C9 6.7 6 10.2 6 14a6 6 0 0 0 12 0c0-3.8-3-7.3-6-11.3z" />
  ),
  camera: (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <Circle cx={12} cy={13.5} r={3.5} />
    </>
  ),
  image: (
    <>
      <Rect x={3} y={4} width={18} height={16} rx={2} />
      <Circle cx={9} cy={10} r={2} />
      <Path d="m21 16-5-5L5 20" />
    </>
  ),
  pin: (
    <>
      <Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <Circle cx={12} cy={9.5} r={2.5} />
    </>
  ),
  calendar: (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  flag: <Path d="M5 21V4h11l-2 4 2 4H5" />,
  tag: (
    <>
      <Path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" />
      <Circle cx={8} cy={8} r={1.5} />
    </>
  ),
  check: <Path d="M5 12.5 9.5 17 19 7.5" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  back: <Path d="m15 18-6-6 6-6" />,
  next: <Path d="m9 6 6 6-6 6" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  logout: (
    <Path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
  ),
  chat: <Path d="M4 5h16v11H9l-5 4z" />,
  bolt: <Path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
};

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color = colors.ink,
  stroke = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  stroke?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round">
      {ICONS[name]}
    </Svg>
  );
}

/** A rounded colour tile with an icon, used for categories. */
export function IconTile({
  theme,
  size = 44,
}: {
  theme: CategoryTheme;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: theme.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={theme.icon} size={size * 0.5} color={theme.tint} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Category and status themes: colour and icon come from the data, so new
// categories added in Dataverse still get a sensible look.

export type CategoryTheme = {icon: IconName; tint: string; soft: string};

export function categoryTheme(name = '', problem = ''): CategoryTheme {
  const n = name.toLowerCase();
  let theme: CategoryTheme = {icon: 'home', tint: '#5A4A8C', soft: '#ECE8F6'};
  if (/park|tree|graffiti|public space/.test(n)) {
    theme = {icon: 'tree', tint: '#2E7D5B', soft: '#E3F1E9'};
  } else if (/road|street|sidewalk|traffic|pothole/.test(n)) {
    theme = {icon: 'cone', tint: '#B5620B', soft: '#FBEBD6'};
  } else if (/waste|recycl|garbage|trash|dump/.test(n)) {
    theme = {icon: 'trash', tint: '#16767C', soft: '#DDF0F1'};
  } else if (/water|utilit|sewer|drain|leak/.test(n)) {
    theme = {icon: 'droplet', tint: '#2462A8', soft: '#E1EBF7'};
  }
  // Colour follows the category; a more specific problem type can refine the icon.
  const p = problem.toLowerCase();
  const icon: IconName | undefined = /light|lamp/.test(p)
    ? 'light'
    : /tree|park|graffiti/.test(p)
    ? 'tree'
    : /pothole|road|sign|sidewalk/.test(p)
    ? 'cone'
    : /garbage|trash|bulk|recycl|dump/.test(p)
    ? 'trash'
    : /water|leak|sewer|drain|hydrant/.test(p)
    ? 'droplet'
    : undefined;
  return icon ? {...theme, icon} : theme;
}

/** The four stages a person sees; the six Dataverse statuses fold into them. */
export const STAGES = [
  {title: 'Received', text: 'Your report reached the city.'},
  {title: 'Reviewed', text: 'A city team has checked it.'},
  {title: 'In progress', text: 'Crews are working on it.'},
  {title: 'Fixed', text: 'All done. Thanks for helping!'},
];

const STAGE_TONES = [
  {tint: '#2462A8', soft: '#E1EBF7'},
  {tint: '#5A4A8C', soft: '#ECE8F6'},
  {tint: '#B5620B', soft: '#FBEBD6'},
  {tint: '#2E7D5B', soft: '#E3F1E9'},
];

export function statusTheme(code?: number) {
  const c = code ?? 100000000;
  const stage =
    (
      {
        100000000: 0,
        100000001: 1,
        100000002: 1,
        100000003: 2,
        100000004: 3,
        100000005: 3,
      } as Record<number, number>
    )[c] ?? 0;
  return {label: STATUS[c] ?? 'Submitted', stage, ...STAGE_TONES[stage]};
}

/** How a screen reader announces where a request is, for example "Stage 2 of 4: Reviewed". */
export const stageLabel = (stage: number) =>
  `Stage ${stage + 1} of ${STAGES.length}: ${STAGES[stage].title}`;

/** Joins the visible parts of a card into one label, so a screen reader reads it in one go. */
export const readAloud = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join('. ');

/**
 * Names a text field after the visible label above it (give that label the same nativeID).
 * Android links the field to the label instead of setting a content description, so TalkBack
 * still reads what was typed.
 */
export const fieldLabel = (nativeID: string, label: string) =>
  Platform.OS === 'android'
    ? {accessibilityLabelledBy: nativeID}
    : {accessibilityLabel: label};

export function StatusChip({code}: {code?: number}) {
  const t = statusTheme(code);
  return (
    <View style={[s.chip, {backgroundColor: t.soft}]}>
      <View style={[s.chipDot, {backgroundColor: t.tint}]} />
      <Text style={[s.chipText, {color: t.tint}]}>{t.label}</Text>
    </View>
  );
}

/** Four short segments that fill as the request moves through the stages. */
export function StageBar({code}: {code?: number}) {
  const t = statusTheme(code);
  return (
    <View style={s.stageBar}>
      {STAGES.map((_, i) => (
        <View
          key={i}
          style={[
            s.stageSeg,
            {backgroundColor: i <= t.stage ? t.tint : colors.line},
          ]}
        />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------

export function Button({
  title,
  onPress,
  busy,
  disabled,
  variant = 'primary',
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'quiet' | 'light';
  icon?: IconName;
  style?: ViewStyle;
}) {
  const bg = {primary: colors.navy, quiet: '#E9ECF1', light: '#FFFFFF'}[
    variant
  ];
  const fg = variant === 'primary' ? '#FFFFFF' : colors.navy;
  return (
    <Pressable
      accessibilityRole="button"
      // Keeps the name while the spinner replaces the text.
      accessibilityLabel={title}
      accessibilityState={{busy: !!busy}}
      onPress={onPress}
      disabled={disabled || busy}
      style={({pressed}) => [
        s.button,
        {backgroundColor: bg},
        (disabled || busy) && {opacity: 0.4},
        pressed && {transform: [{scale: 0.98}], opacity: 0.92},
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={20} color={fg} stroke={2.2} /> : null}
          <Text style={[s.buttonText, {color: fg}]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A plain error message. Pass onRetry when nothing else on the screen lets people try again. */
export function ErrorNote({
  text,
  onRetry,
}: {
  text?: string;
  onRetry?: () => void;
}) {
  // Screen readers don't notice a message that appears on its own, so read it out.
  useEffect(() => {
    if (text) {
      AccessibilityInfo.announceForAccessibility(text);
    }
  }, [text]);
  return text ? (
    <View style={s.error}>
      <Text style={s.errorText}>{text}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          hitSlop={10}
          style={s.retry}>
          <Text style={s.retryText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  ) : null;
}

/** Top bar with a round back button and an optional step counter. */
export function TopBar({
  onBack,
  step,
  steps,
  dark,
}: {
  onBack: () => void;
  step?: number;
  steps?: number;
  dark?: boolean;
}) {
  return (
    <View style={s.topBar}>
      <Pressable
        onPress={onBack}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={[s.round, dark && {backgroundColor: 'rgba(15,39,66,0.55)'}]}>
        <Icon name="back" size={22} color={dark ? '#fff' : colors.ink} />
      </Pressable>
      {steps ? (
        <View style={s.steps}>
          {Array.from({length: steps}).map((_, i) => (
            <View
              key={i}
              style={[
                s.stepSeg,
                {backgroundColor: i < (step ?? 0) ? colors.navy : colors.line},
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[s.card, style]}>{children}</View>;
}

const s = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
  },
  buttonText: {fontSize: 16, fontWeight: '700', letterSpacing: -0.1},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipDot: {width: 6, height: 6, borderRadius: 3},
  chipText: {fontSize: 12, fontWeight: '700'},
  stageBar: {flexDirection: 'row', gap: 4},
  stageSeg: {flex: 1, height: 4, borderRadius: 2},
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    padding: 12,
    marginVertical: 8,
  },
  errorText: {color: colors.danger, fontSize: 14, lineHeight: 20},
  retry: {alignSelf: 'flex-start', marginTop: 8},
  retryText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F2742',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 2},
    elevation: 2,
  },
  steps: {flex: 1, flexDirection: 'row', gap: 6, paddingRight: 8},
  stepSeg: {flex: 1, height: 4, borderRadius: 2},
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0F2742',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 4},
    elevation: 2,
  },
});
