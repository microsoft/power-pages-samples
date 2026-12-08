import React, {useEffect, useRef} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Button, Icon, STAGES, colors, readAloud, stageLabel, type} from '../ui';

/** Shown right after a report is sent. */
export function DoneScreen({
  number,
  title,
  onView,
  onHome,
}: {
  number: string;
  title: string;
  onView: () => void;
  onHome: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('Report sent');
    Animated.spring(pop, {
      toValue: 1,
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [pop]);

  return (
    <View
      style={[
        s.wrap,
        {paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20},
      ]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />
      <View style={s.center}>
        <Animated.View
          style={[s.halo, {transform: [{scale: pop}], opacity: pop}]}>
          <View style={s.check}>
            <Icon name="check" size={38} color={colors.navy} stroke={2.6} />
          </View>
        </Animated.View>
        <Text
          accessibilityRole="header"
          style={[type.display, s.white, {marginTop: 28, textAlign: 'center'}]}>
          Report sent
        </Text>
        <Text style={s.sub}>
          Thanks for looking out for your neighbourhood. We will keep you posted
          here.
        </Text>
        <View
          accessible
          accessibilityLabel={readAloud(
            title,
            number && `Request number ${number}`,
          )}
          style={s.ticket}>
          <Text style={s.ticketLabel}>{title}</Text>
          {number ? <Text style={s.ticketNumber}>{number}</Text> : null}
        </View>

        <View accessible accessibilityLabel={stageLabel(0)} style={s.next}>
          {STAGES.map((st, i) => (
            <View key={st.title} style={s.nextRow}>
              <View style={[s.nextDot, i === 0 && s.nextDotOn]}>
                {i === 0 ? (
                  <Icon name="check" size={12} color={colors.navy} stroke={3} />
                ) : null}
              </View>
              <Text style={[s.nextText, i === 0 && {color: '#fff'}]}>
                {st.title}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{gap: 10}}>
        <Button title="Track this report" variant="light" onPress={onView} />
        <Pressable
          onPress={onHome}
          accessibilityRole="button"
          style={s.link}
          hitSlop={8}>
          <Text style={s.linkText}>Back to home</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: colors.navy, paddingHorizontal: 24},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  white: {color: '#fff'},
  halo: {
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 300,
  },
  ticket: {
    marginTop: 28,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  ticketLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 13,
    fontWeight: '600',
  },
  ticketNumber: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  next: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginTop: 24,
  },
  nextRow: {alignItems: 'center', gap: 6, flex: 1},
  nextDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextDotOn: {backgroundColor: colors.signal, borderColor: colors.signal},
  nextText: {color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '600'},
  link: {height: 48, alignItems: 'center', justifyContent: 'center'},
  linkText: {color: 'rgba(255,255,255,0.8)', fontSize: 16, fontWeight: '700'},
});
